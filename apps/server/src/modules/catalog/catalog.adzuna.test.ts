import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestSchema, silentLogger, type TestSchema } from "../../test-support/database";
import { createFakeHttp, type FakeRoute } from "../../test-support/fake-http";
import { createRegistryRepository } from "../registry/registry.repository";
import { createRegistryService } from "../registry/registry.service";
import { createCatalogRepository, type CatalogRepository } from "./catalog.repository";
import { createCatalogService, type CatalogService } from "./catalog.service";
import { createConnectors } from "./connectors";

const T0 = new Date("2026-12-30T10:00:00.000Z");
const searchUrl = (what: string) =>
  `https://api.adzuna.com/v1/api/jobs/in/search/1?${new URLSearchParams({
    app_id: "id",
    app_key: "key",
    what,
    max_days_old: "2",
    sort_by: "date",
    results_per_page: "50",
    "content-type": "application/json",
  }).toString()}`;

/** Adzuna adds per-search parameters (se, v) to redirect_url: different on every search. */
const result = (id: string, se: string) => ({
  id,
  title: "Software Engineer I",
  description: "0-2 years of experience with Java",
  created: "2026-12-29T06:30:00Z",
  redirect_url: `https://www.adzuna.in/jobs/land/ad/${id}?se=${se}&utm_medium=api&utm_source=app&v=${se}V`,
  company: { display_name: "Example Fintech" },
  location: { display_name: "Bengaluru, Karnataka", area: ["India", "Karnataka", "Bengaluru"] },
});
const page = (...results: object[]) => JSON.stringify({ count: results.length, results });

describe("catalog feeds (Adzuna, end to end against Postgres)", () => {
  let schema: TestSchema;
  let service: CatalogService;
  let repo: CatalogRepository;
  const routes: Record<string, FakeRoute> = {};

  beforeAll(async () => {
    schema = await createTestSchema({ migrate: true });
    const registryRepo = createRegistryRepository(schema.db);
    const http = createFakeHttp(routes);
    repo = createCatalogRepository(schema.db);
    service = createCatalogService({
      repository: repo,
      transaction: (work) => schema.db.transaction().execute((trx) => work(createCatalogRepository(trx))),
      registry: createRegistryService({ repository: registryRepo, http, now: () => T0 }),
      http,
      now: () => T0,
      log: silentLogger,
      connectors: createConnectors({ adzuna: { appId: "id", appKey: "key" } }),
      feedTargets: ["software engineer", "sde"].map((query) => ({
        connectorId: "adzuna",
        config: { query, maxDaysOld: 2, maxPages: 3 },
        label: `Adzuna · ${query}`,
        intervalMinutes: 180,
      })),
    });
    await service.ensureTargets();
  });
  afterAll(async () => {
    await schema.drop();
  });

  const runAll = async () => {
    const summaries = [];
    for (const t of await repo.listTargets()) summaries.push(await service.runTarget(t.id));
    return summaries;
  };

  it("stores a job two searches found once, as a lead that applies through Adzuna", async () => {
    routes[searchUrl("software engineer")] = page(result("501", "aaa"));
    routes[searchUrl("sde")] = page(result("501", "bbb"));
    await runAll();
    const postings = await schema.db.selectFrom("job_posting").selectAll().execute();
    expect(postings).toHaveLength(1);
    expect(postings[0]).toMatchObject({
      company_name: "Example Fintech",
      location_fit: "india",
      level_fit: "fits",
      role_family: "general",
      is_lead: true,
      apply_url: "https://www.adzuna.in/jobs/land/ad/501?utm_medium=api&utm_source=app",
    });
    const listings = await schema.db.selectFrom("job_posting_source").selectAll().execute();
    expect(listings.map((l) => [l.apply_via, l.attribution])).toEqual([
      ["source_link", { label: "Adzuna", href: "https://www.adzuna.in" }],
      ["source_link", { label: "Adzuna", href: "https://www.adzuna.in" }],
    ]);
  });

  it("sees the same job as unchanged on the next poll, though its per-search parameters changed", async () => {
    routes[searchUrl("software engineer")] = page(result("501", "ccc"));
    routes[searchUrl("sde")] = page(result("501", "ddd"));
    const summaries = await runAll();
    expect(summaries.map((s) => [s.status, s.recordsChanged, s.jobsNew])).toEqual([
      ["succeeded", 0, 0],
      ["succeeded", 0, 0],
    ]);
  });
});
