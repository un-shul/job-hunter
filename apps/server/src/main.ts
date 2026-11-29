import { loadConfig } from "./config";
import { registerSystemController } from "./modules/system/system.controller";
import { registerSystemJobs } from "./modules/system/system.jobs";
import { createSystemRepository } from "./modules/system/system.repository";
import { createSystemService } from "./modules/system/system.service";
import { createDb, createPool } from "./platform/db/database";
import { loadMigrations, runMigrations } from "./platform/db/migrator";
import { createHttpServer } from "./platform/http/server";
import { createLogger } from "./platform/logger";
import { probeQueue, startQueue } from "./platform/queue";

/** Composition root (ADR 0008): the only place that knows how the layers are wired together. */
async function main(): Promise<void> {
  const config = loadConfig();
  const log = createLogger({ level: config.logLevel, pretty: config.env === "development" });

  // Infrastructure
  const pool = createPool(config.databaseUrl, log);
  // A local, single-instance app: applying pending migrations on start removes a manual step.
  // runMigrations refuses to continue if the files and the database disagree.
  await runMigrations(pool, await loadMigrations(), log);
  const db = createDb(pool);
  const queue = await startQueue({ connectionString: config.databaseUrl, log });

  // Modules: repository -> service -> controller / jobs
  const systemService = createSystemService({
    repository: createSystemRepository(db),
    probeQueue: () => probeQueue(queue),
    now: () => new Date(),
  });

  if (config.workersEnabled) {
    await registerSystemJobs(queue, systemService);
  }

  const app = createHttpServer({
    log,
    policy: { allowedHosts: config.allowedHosts, allowedOrigins: config.allowedOrigins },
  });
  registerSystemController(app, systemService);

  // Bind to loopback only (ADR 0007).
  await app.listen({ host: "127.0.0.1", port: config.port });

  let stopping = false;
  const shutdown = async (signal: NodeJS.Signals) => {
    if (stopping) return;
    stopping = true;
    log.info({ signal }, "shutting down");
    try {
      await app.close();
      await queue.stop({ graceful: true, timeout: 10_000 });
      await db.destroy(); // ends the pool
    } catch (err) {
      log.error({ err }, "error during shutdown");
      process.exitCode = 1;
    }
  };
  process.once("SIGINT", (signal) => void shutdown(signal));
  process.once("SIGTERM", (signal) => void shutdown(signal));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
