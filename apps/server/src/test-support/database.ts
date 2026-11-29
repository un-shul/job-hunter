import { randomBytes } from "node:crypto";
import pg from "pg";
import { pino } from "pino";
import { createDb, createPool, type Db } from "../platform/db/database";
import { loadMigrations, runMigrations } from "../platform/db/migrator";
import { TEST_DATABASE_URL } from "./env";

export const silentLogger = pino({ level: "silent" });

export interface TestSchema {
  name: string;
  pool: pg.Pool;
  db: Db;
  drop(): Promise<void>;
}

/**
 * A throwaway Postgres schema per test file, so files can run in parallel without seeing
 * each other's tables. Pass `migrate: true` to apply the real migrations.
 */
export async function createTestSchema(options: { migrate?: boolean } = {}): Promise<TestSchema> {
  const name = `test_${randomBytes(6).toString("hex")}`;
  await adminQuery(`CREATE SCHEMA ${name}`);

  const pool = createPool(TEST_DATABASE_URL, silentLogger, { options: `-c search_path=${name},public` });
  if (options.migrate) {
    await runMigrations(pool, await loadMigrations(), silentLogger);
  }
  const db = createDb(pool);

  return {
    name,
    pool,
    db,
    async drop() {
      await db.destroy(); // also ends the pool
      await adminQuery(`DROP SCHEMA ${name} CASCADE`);
    },
  };
}

async function adminQuery(sql: string): Promise<void> {
  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}
