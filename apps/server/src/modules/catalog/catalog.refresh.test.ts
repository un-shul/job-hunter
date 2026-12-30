import { FreshnessSchema, RefreshResponseSchema } from "@jobhunter/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHttpServer, type HttpServer } from "../../platform/http/server";
import { createTestSchema, silentLogger, type TestSchema } from "../../test-support/database";
import { createFakeHttp } from "../../test-support/fake-http";
import { createRegistryRepository } from "../registry/registry.repository";
import { createRegistryService } from "../registry/registry.service";
import { registerCatalogController } from "./catalog.controller";
import { createCatalogRepository, type CatalogRepository } from "./catalog.repository";
import { createCatalogService } from "./catalog.service";

const NOW = new Date("2026-12-30T10:00:00.000Z");
const HOST = "127.0.0.1:4870";
const ORIGIN = "http://127.0.0.1:4870";
const minutesAgo = (n: number) => new Date(NOW.getTime() - n * 60_000);

describe('"Check now" and "Last checked" (against Postgres)', () => {
  let schema: TestSchema;
  let repo: CatalogRepository;
  let app: HttpServer;
  let dispatched = 0;
  const ids: Record<string, number> = {};

  beforeAll(async () => {
    schema = await createTestSchema({ migrate: true });
    repo = createCatalogRepository(schema.db);
    const http = createFakeHttp({});
    const service = createCatalogService({
      repository: repo,
      transaction: (work) => schema.db.transaction().execute((trx) => work(createCatalogRepository(trx))),
      registry: createRegistryService({ repository: createRegistryRepository(schema.db), http, now: () => NOW }),
      http,
      now: () => NOW,
      log: silentLogger,
      feedTargets: [],
    });
    // Board checked 5 minutes ago, board checked 30 minutes ago, feed checked 30 minutes ago.
    const add = async (key: string, connectorId: string, lastRunMinutesAgo: number) => {
      const t = await repo.upsertTarget(
        { connectorId, atsBoardId: null, config: { key }, label: key, intervalMinutes: 60 },
        minutesAgo(90),
      );
      await repo.recordTargetSuccess(t.id, minutesAgo(lastRunMinutesAgo), new Date(NOW.getTime() + 30 * 60_000));
      ids[key] = t.id;
    };
    await add("fresh-board", "greenhouse", 5);
    await add("older-board", "greenhouse", 30);
    await add("feed", "himalayas", 30);

    app = createHttpServer({
      log: silentLogger,
      policy: { allowedHosts: new Set([HOST]), allowedOrigins: new Set([ORIGIN]) },
    });
    registerCatalogController(app, service, () => {
      dispatched++;
      return Promise.resolve();
    });
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await schema.drop();
  });

  const freshness = async () =>
    FreshnessSchema.parse((await app.inject({ method: "GET", url: "/api/freshness", headers: { host: HOST } })).json());

  it("says when the list was last checked", async () => {
    expect(await freshness()).toEqual({ lastCheckedAt: minutesAgo(5).toISOString(), checking: 0, failing: 0 });
  });

  it("makes sources due now, except ones checked more recently than their terms allow, then dispatches", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/refresh",
      headers: { host: HOST, origin: ORIGIN, "content-type": "application/json" },
      payload: "{}",
    });
    expect(RefreshResponseSchema.parse(res.json())).toEqual({ queued: 1 });
    expect(dispatched).toBe(1);
    const due = new Set((await repo.listDueTargets(NOW, 50)).map((t) => t.id));
    expect(due.has(ids["older-board"]!)).toBe(true); // a board may be re-polled after 15 minutes
    expect(due.has(ids["fresh-board"]!)).toBe(false); // checked 5 minutes ago
    expect(due.has(ids["feed"]!)).toBe(false); // Himalayas: not more than hourly
    expect((await freshness()).checking).toBe(1);
  });

  it("refuses a cross-site request", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/refresh",
      headers: { host: HOST, origin: "https://evil.example", "content-type": "application/json" },
      payload: "{}",
    });
    expect(res.statusCode).toBe(403);
  });
});
