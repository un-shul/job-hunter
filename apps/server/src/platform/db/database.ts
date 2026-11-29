import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import type { Logger } from "../logger";
import type { Database } from "./schema";

export type Db = Kysely<Database>;

export function createPool(connectionString: string, log: Logger, options: { options?: string } = {}): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max: 10,
    application_name: "jobhunter",
    ...(options.options ? { options: options.options } : {}),
  });
  // An idle client can error (e.g. Postgres restarted). Without a listener this would crash the process.
  pool.on("error", (err) => log.error({ err }, "idle database client error"));
  return pool;
}

export function createDb(pool: pg.Pool): Db {
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}
