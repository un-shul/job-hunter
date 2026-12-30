import { loadConfig } from "./config";
import { registerCatalogController } from "./modules/catalog/catalog.controller";
import { dispatchDue, registerCatalogJobs } from "./modules/catalog/catalog.jobs";
import { createCatalogRepository, type CatalogRepository } from "./modules/catalog/catalog.repository";
import { createCatalogService } from "./modules/catalog/catalog.service";
import { ADZUNA_HOST_RULES, createConnectors, feedTargets } from "./modules/catalog/connectors";
import { registerJobsController } from "./modules/catalog/jobs.controller";
import { createJobsRepository } from "./modules/catalog/jobs.repository";
import { createJobsService } from "./modules/catalog/jobs.service";
import { registerRegistryController } from "./modules/registry/registry.controller";
import { createRegistryRepository } from "./modules/registry/registry.repository";
import { createRegistryService } from "./modules/registry/registry.service";
import { registerSystemController } from "./modules/system/system.controller";
import { registerSystemJobs } from "./modules/system/system.jobs";
import { createSystemRepository } from "./modules/system/system.repository";
import { createSystemService } from "./modules/system/system.service";
import { createDb, createPool } from "./platform/db/database";
import { loadMigrations, runMigrations } from "./platform/db/migrator";
import { createPoliteHttpClient } from "./platform/http-client/client";
import { createHttpServer } from "./platform/http/server";
import { registerSecurityHeaders, registerStaticUi } from "./platform/http/static";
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
  // The only way the app talks to job sources: robots.txt, spacing, retries, hard stops (ADR 0005).
  const http = createPoliteHttpClient({ log, hostRules: config.adzuna ? ADZUNA_HOST_RULES : {} });
  log.info(`Adzuna India: ${config.adzuna ? "on" : "off (no key in .env)"}`);
  const now = () => new Date();

  // Modules: repository -> service -> controller / jobs
  const systemService = createSystemService({
    repository: createSystemRepository(db),
    probeQueue: () => probeQueue(queue),
    now,
  });
  const registryService = createRegistryService({ repository: createRegistryRepository(db), http, now });
  const catalogService = createCatalogService({
    repository: createCatalogRepository(db),
    // Unit of work: the service gets transactions without knowing about the database.
    transaction: <T>(work: (repository: CatalogRepository) => Promise<T>) =>
      db.transaction().execute((trx) => work(createCatalogRepository(trx))),
    registry: registryService,
    http,
    now,
    log,
    connectors: createConnectors({ adzuna: config.adzuna }),
    feedTargets: feedTargets({ adzuna: config.adzuna !== null }),
  });

  // Level and role tags made by older rules are refreshed from stored data before anything reads them.
  await catalogService.retag();

  if (config.workersEnabled) {
    await registerSystemJobs(queue, systemService);
    await registerCatalogJobs(queue, catalogService, log);
  }

  const app = createHttpServer({
    log,
    policy: { allowedHosts: config.allowedHosts, allowedOrigins: config.allowedOrigins },
  });
  registerSecurityHeaders(app);
  registerSystemController(app, systemService);
  registerRegistryController(app, registryService);
  registerJobsController(app, createJobsService({ repository: createJobsRepository(db), now }));
  registerCatalogController(
    app,
    catalogService,
    config.workersEnabled ? () => dispatchDue(queue, catalogService) : null,
  );
  const servingUi = await registerStaticUi(app);

  // Bind to loopback only (ADR 0007).
  await app.listen({ host: "127.0.0.1", port: config.port });
  if (servingUi) log.info(`Job Hunter is running at http://127.0.0.1:${config.port}`);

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
