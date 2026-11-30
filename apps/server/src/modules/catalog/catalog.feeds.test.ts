import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestSchema, silentLogger, type TestSchema } from "../../test-support/database";
import { createFakeHttp, type FakeRoute } from "../../test-support/fake-http";
import { createRegistryRepository } from "../registry/registry.repository";
import { createRegistryService } from "../registry/registry.service";
import { createCatalogRepository, type CatalogRepository } from "./catalog.repository";
import { createCatalogService, type CatalogService } from "./catalog.service";

const T0 = new Date("2026-11-29T10:00:00.000Z");
const DAY = 86_400_000;
const searchUrl = (q: string) =>
  `https://himalayas.app/jobs/api/search?${new URLSearchParams({ q, country: "IN", sort: "recent" }).toString()}`;

const himalayasJob = (slug: string, company: string, expiresInDays: number) => ({
  guid: `https://himalayas.app/companies/${slug}/jobs/backend-engineer`,
  title: "Backend Engineer",
  companyName: company,
  applicationLink: `https://himalayas.app/companies/${slug}/jobs/backend-engineer?utm_source=api`,
  description: "<p>Build APIs</p>",
  locationRestrictions: ["India"],
  timezoneRestrictions: [5.5],
  employmentType: "Full Time",
  pubDate: Math.floor(T0.getTime() / 1000),
  expiryDate: Math.floor((T0.getTime() + expiresInDays * DAY) / 1000),
});
const page = (...jobs: object[]) => JSON.stringify({ jobs, totalCount: jobs.length });

describe("catalog feeds (Himalayas, end to end against Postgres)", () => {
  let schema: TestSchema;
  let service: CatalogService;
  let repo: CatalogRepository;
  let clock = T0;
  const routes: Record<string, FakeRoute> = {};

  beforeAll(async () => {
    schema = await createTestSchema({ migrate: true });
    const registryRepo = createRegistryRepository(schema.db);
    await registryRepo.upsertCompany({ name: "Atlan", normalizedName: "atlan" }); // already in the registry
    const http = createFakeHttp(routes);
    repo = createCatalogRepository(schema.db);
    service = createCatalogService({
      repository: repo,
      transaction: (work) => schema.db.transaction().execute((trx) => work(createCatalogRepository(trx))),
      registry: createRegistryService({ repository: registryRepo, http, now: () => clock }),
      http,
      now: () => clock,
      log: silentLogger,
      feedTargets: ["backend engineer", "software engineer"].map((query) => ({
        connectorId: "himalayas",
        config: { query, country: "IN" },
        label: `Himalayas · ${query}`,
        intervalMinutes: 240,
      })),
    });
  });
  afterAll(async () => {
    await schema.drop();
  });

  const postings = () => schema.db.selectFrom("job_posting").selectAll().orderBy("company_name").execute();
  const listings = () => schema.db.selectFrom("job_posting_source").selectAll().orderBy("id").execute();
  const runAll = async () => {
    for (const t of await repo.listTargets()) await service.runTarget(t.id);
  };

  it("creates one target per feed query", async () => {
    expect(await service.ensureTargets()).toBe(2);
    expect((await repo.listTargets()).map((t) => t.connector_id)).toEqual(["himalayas", "himalayas"]);
  });

  it("stores a job found by two queries once, with one listing per query", async () => {
    const atlan = himalayasJob("atlan", "Atlan", 30);
    const other = himalayasJob("unknown-co", "Unknown Co", 2);
    routes[searchUrl("backend engineer")] = page(atlan, other);
    routes[searchUrl("software engineer")] = page(atlan);
    await runAll();

    const all = await postings();
    expect(all).toHaveLength(2);
    expect(all.map((p) => [p.company_name, p.location_fit])).toEqual([
      ["Atlan", "remote_india"],
      ["Unknown Co", "remote_india"],
    ]);
    // Identity is the canonical URL, without the tracking parameter...
    expect(all[0]?.canonical_url).toBe("https://himalayas.app/companies/atlan/jobs/backend-engineer");
    // ...while Apply keeps the source's link unchanged, as its terms require.
    expect(all[0]?.apply_url).toBe("https://himalayas.app/companies/atlan/jobs/backend-engineer?utm_source=api");
    expect((await listings()).filter((l) => l.job_posting_id === all[0]?.id)).toHaveLength(2);
  });

  it("records the source's terms on each listing", async () => {
    const l = (await listings())[0];
    expect(l).toMatchObject({
      match_method: "canonical_url",
      apply_via: "source_link",
      attribution: { label: "Himalayas", href: "https://himalayas.app" },
    });
  });

  it("links feed jobs to registry companies by name, and leaves unknown companies unlinked", async () => {
    const atlanCompany = await schema.db
      .selectFrom("company")
      .select("id")
      .where("normalized_name", "=", "atlan")
      .executeTakeFirstOrThrow();
    const [atlan, other] = await postings();
    expect(atlan?.company_id).toBe(atlanCompany.id);
    expect(other?.company_id).toBeNull();
  });

  it("never closes feed jobs by absence: page 1 of a search isn't the whole board", async () => {
    routes[searchUrl("backend engineer")] = page();
    routes[searchUrl("software engineer")] = page();
    for (let i = 0; i < 3; i++) {
      clock = new Date(clock.getTime() + 3_600_000);
      await runAll();
    }
    expect((await postings()).every((p) => p.status === "open")).toBe(true);
  });

  it("deletes jobs past their expiry, raw payloads included, as the source's terms require", async () => {
    clock = new Date(T0.getTime() + 3 * DAY); // "Unknown Co" expired after 2 days; Atlan's runs 30
    const rawBefore = await schema.db.selectFrom("raw_job_record").select("external_id").execute();
    expect(await service.expire()).toEqual({ purged: 1, closed: 0, deleted: 0 });

    expect((await postings()).map((p) => p.company_name)).toEqual(["Atlan"]);
    const rawAfter = await schema.db.selectFrom("raw_job_record").select("external_id").execute();
    expect(rawBefore.some((r) => r.external_id.includes("unknown-co"))).toBe(true);
    expect(rawAfter.some((r) => r.external_id.includes("unknown-co"))).toBe(false);
    expect((await listings()).every((l) => !l.external_id.includes("unknown-co"))).toBe(true);
  });

  it("closes (rather than deletes) expired postings from sources without a purge rule", async () => {
    const [atlan] = await postings();
    // Pretend an ATS board also lists Atlan's job: its terms now govern the posting, so it must survive the purge.
    const board = await repo.upsertTarget(
      { connectorId: "greenhouse", atsBoardId: null, config: { boardKey: "x" }, label: "x", intervalMinutes: 60 },
      clock,
    );
    const rawId = await repo.insertRawRecord(board.id, "gh-1", "h", "{}", clock);
    await repo.upsertListing(
      {
        postingId: atlan!.id,
        targetId: board.id,
        externalId: "gh-1",
        rawId,
        matchMethod: "ats_identity",
        sourceUrl: null,
        applyVia: "employer",
        attribution: null,
      },
      clock,
    );

    clock = new Date(T0.getTime() + 31 * DAY);
    expect(await service.expire()).toEqual({ purged: 0, closed: 1, deleted: 0 });
    expect((await postings())[0]).toMatchObject({ company_name: "Atlan", status: "closed" });
  });
});
