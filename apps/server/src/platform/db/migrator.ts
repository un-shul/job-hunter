import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type pg from "pg";
import type { Logger } from "../logger";

/**
 * Forward-only, plain-SQL migrations (ADR 0006).
 *
 * - Files are named `NNNN_snake_case.sql` and applied in version order.
 * - Each file runs in its own transaction, together with its schema_migrations row.
 * - A checksum detects files edited after they were applied: add a new migration instead.
 * - A session advisory lock stops two processes from migrating at the same time.
 */

export const MIGRATIONS_DIR = fileURLToPath(new URL("../../../migrations", import.meta.url));

export interface MigrationFile {
  version: number;
  name: string;
  filename: string;
  sql: string;
  checksum: string;
}

export interface AppliedMigration {
  version: number;
  name: string;
  checksum: string;
}

const FILENAME = /^(\d{4})_([a-z0-9_]+)\.sql$/;
/** Arbitrary constant identifying "job hunter schema migrations" among advisory locks. */
const ADVISORY_LOCK_KEY = 724_310_001;

export async function loadMigrations(dir: string = MIGRATIONS_DIR): Promise<MigrationFile[]> {
  const filenames = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const files: MigrationFile[] = [];
  for (const filename of filenames) {
    const match = FILENAME.exec(filename);
    if (!match?.[1] || !match[2]) {
      throw new Error(`Invalid migration filename "${filename}": expected NNNN_snake_case.sql`);
    }
    const sql = await readFile(path.join(dir, filename), "utf8");
    files.push({
      version: Number(match[1]),
      name: match[2],
      filename,
      sql,
      checksum: createHash("sha256").update(sql).digest("hex"),
    });
  }
  return files;
}

/**
 * Pure: decide which files to apply, or explain why the files on disk and the database disagree.
 * Throwing here is deliberate. Silently "fixing" a mismatch would leave the schema in an unknown state.
 */
export function planMigrations(files: MigrationFile[], applied: AppliedMigration[]): MigrationFile[] {
  const byVersion = new Map<number, MigrationFile>();
  for (const file of files) {
    const existing = byVersion.get(file.version);
    if (existing) {
      throw new Error(`Two migrations share version ${file.version}: ${existing.filename} and ${file.filename}`);
    }
    byVersion.set(file.version, file);
  }

  for (const done of applied) {
    const file = byVersion.get(done.version);
    if (!file) {
      throw new Error(`Migration ${done.version} (${done.name}) is applied but its file is missing`);
    }
    if (file.checksum !== done.checksum) {
      throw new Error(`Migration ${file.filename} was modified after it was applied; add a new migration instead`);
    }
  }

  const appliedVersions = new Set(applied.map((a) => a.version));
  const latestApplied = Math.max(0, ...appliedVersions);
  const pending = files.filter((f) => !appliedVersions.has(f.version)).sort((a, b) => a.version - b.version);

  const outOfOrder = pending.find((f) => f.version < latestApplied);
  if (outOfOrder) {
    throw new Error(
      `Migration ${outOfOrder.filename} is older than the latest applied version (${latestApplied}); renumber it`,
    );
  }
  return pending;
}

/** Applies pending migrations. Returns the filenames that were applied (empty when up to date). */
export async function runMigrations(pool: pg.Pool, files: MigrationFile[], log: Logger): Promise<string[]> {
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [ADVISORY_LOCK_KEY]);
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version    integer PRIMARY KEY,
          name       text NOT NULL,
          checksum   text NOT NULL,
          applied_at timestamptz NOT NULL DEFAULT now()
        )`);
      const { rows } = await client.query<AppliedMigration>(
        "SELECT version, name, checksum FROM schema_migrations ORDER BY version",
      );

      const pending = planMigrations(files, rows);
      for (const migration of pending) {
        await client.query("BEGIN");
        try {
          await client.query(migration.sql);
          await client.query("INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)", [
            migration.version,
            migration.name,
            migration.checksum,
          ]);
          await client.query("COMMIT");
        } catch (err) {
          await client.query("ROLLBACK");
          throw new Error(`Migration ${migration.filename} failed and was rolled back`, { cause: err });
        }
        log.info({ migration: migration.filename }, "applied migration");
      }
      return pending.map((m) => m.filename);
    } finally {
      await client.query("SELECT pg_advisory_unlock($1)", [ADVISORY_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
}
