import { loadConfig } from "../config";
import { createPool } from "../platform/db/database";
import { loadMigrations, runMigrations } from "../platform/db/migrator";
import { createLogger } from "../platform/logger";

const config = loadConfig();
const log = createLogger({ level: config.logLevel, pretty: config.env === "development" });
const pool = createPool(config.databaseUrl, log);

try {
  const applied = await runMigrations(pool, await loadMigrations(), log);
  log.info({ applied }, applied.length ? "migrations applied" : "database is up to date");
} catch (err) {
  log.error({ err }, "migration failed");
  process.exitCode = 1;
} finally {
  await pool.end();
}
