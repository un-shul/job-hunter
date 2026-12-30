import { BlockedError, JOB_TAG_RULES_VERSION, TransientHttpError } from "@jobhunter/core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestSchema, silentLogger, type TestSchema } from "../../test-support/database";
import { createFakeHttp, type FakeRoute } from "../../test-support/fake-http";
import { createRegistryRepository } from "../registry/registry.repository";
import { createRegistryService } from "../registry/registry.service";
import { createCatalogRepository, type CatalogRepository } from "./catalog.repository";
import { createCatalogService, type CatalogService } from "./catalog.service";

const BOARD_URL = "https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true";
const T0 = new Date("2026-11-29T10:00:00.000Z");

interface GhJob {
  id: number;
  title: string;
  location: string;
  content?: string;
}
const ghJob = ({ id, title, location, content }: GhJob) => ({
  id,
  title,
  absolute_url: `https://job-boards.greenhouse.io/acme/jobs/${id}`,
  location: { name: location },
  content: content ?? "&lt;p&gt;Build things&lt;/p&gt;",
  company_name: "Acme Technologies Pvt Ltd",
  first_published: "2026-11-20T10:00:00Z",
});
const board = (...jobs: GhJob[]) => JSON.stringify({ jobs: jobs.map(ghJob), meta: { total: jobs.length } });

const SDE = { id: 1, title: "Software Engineer I", location: "Bengaluru, India" };
const REMOTE = { id: 2, title: "Backend Engineer", location: "Remote, India" };
const US_ONLY = { id: 3, title: "Staff Engineer", location: "San Francisco, CA" };

describe("catalog ingestion (Greenhouse, end to end against Postgres)", () => {
  let schema: TestSchema;
  let service: CatalogService;
  let repo: CatalogRepository;
  let clock = T0;
  const routes: Record<string, FakeRoute> = {};
  let targetId: number;
  let boardId: number;

  beforeAll(async () => {
    schema = await createTestSchema({ migrate: true });
    const registryRepo = createRegistryRepository(schema.db);
    const company = await registryRepo.upsertCompany({ name: "Acme", normalizedName: "acme", priority: "normal" });
    const b = await registryRepo.upsertBoard({
      companyId: company.id,
      provider: "greenhouse",
      boardKey: "acme",
      region: "global",
      detectedFrom: "test",
    });
    await registryRepo.markBoardVerified(b.id, T0);
    boardId = b.id;

    const http = createFakeHttp(routes);
    repo = createCatalogRepository(schema.db);
    service = createCatalogService({
      repository: repo,
      transaction: (work) => schema.db.transaction().execute((trx) => work(createCatalogRepository(trx))),
      registry: createRegistryService({ repository: registryRepo, http, now: () => clock }),
      http,
      now: () => clock,
      log: silentLogger,
      feedTargets: [], // this file is about ATS boards; feeds have their own test
    });
  });
  afterAll(async () => {
    await schema.drop();
  });

  let run = 0;
  beforeEach(() => {
    clock = new Date(T0.getTime() + ++run * 3_600_000); // each test is an hour later
  });

  const postings = () => schema.db.selectFrom("job_posting").selectAll().orderBy("ats_job_id").execute();
  const target = async () => (await repo.getTarget(targetId))!;
  const rawCount = async () =>
    Number(
      (
        await schema.db
          .selectFrom("raw_job_record")
          .select((eb) => eb.fn.countAll<string>().as("n"))
          .executeTakeFirstOrThrow()
      ).n,
    );

  it("gives every verified board exactly one poll target", async () => {
    expect(await service.ensureTargets()).toBe(1);
    expect(await service.ensureTargets()).toBe(1); // idempotent
    const targets = await repo.listTargets();
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({
      connector_id: "greenhouse",
      config: { boardKey: "acme" },
      interval_minutes: 60,
    });
    targetId = targets[0]!.id;
    expect(await service.dueTargetIds()).toEqual([targetId]);
  });

  it("first run: stores every job, classified and sanitized", async () => {
    routes[BOARD_URL] = board(
      { ...SDE, content: "&lt;p onclick=&quot;x()&quot;&gt;Join us&lt;/p&gt;&lt;script&gt;steal()&lt;/script&gt;" },
      REMOTE,
      US_ONLY,
    );
    const summary = await service.runTarget(targetId);
    expect(summary).toMatchObject({
      status: "succeeded",
      recordsSeen: 3,
      recordsChanged: 3,
      jobsNew: 3,
      jobsClosed: 0,
    });

    const [sde, remote, us] = await postings();
    expect(sde).toMatchObject({
      company_name: "Acme", // the registry's name, not "Acme Technologies Pvt Ltd"
      title: "Software Engineer I",
      normalized_title: "software engineer i",
      location_fit: "india",
      status: "open",
      ats_provider: "greenhouse",
      ats_board_key: "acme",
      ats_job_id: "1",
      description_html: "<p>Join us</p>", // the handler and script are gone
      description_text: "Join us",
      level_fit: "fits",
      level_reason: 'Title says "Engineer I"',
      role_family: "general",
      tag_rules_version: JOB_TAG_RULES_VERSION,
      first_seen_at: clock,
    });
    expect(remote?.location_fit).toBe("remote_india");
    expect(remote?.level_fit).toBe("unstated");
    expect(us?.location_fit).toBe("mismatch");
    expect(us?.level_fit).toBe("senior");

    expect(await target()).toMatchObject({ health: "ok", consecutive_failures: 0, last_ok_at: clock });
    expect((await target()).next_run_at.getTime() - clock.getTime()).toBe(60 * 60_000);
  });

  it("an unchanged board writes no new raw records and keeps first-seen times", async () => {
    const before = await rawCount();
    const firstSeen = (await postings())[0]!.first_seen_at;
    const summary = await service.runTarget(targetId);
    expect(summary).toMatchObject({ recordsSeen: 3, recordsChanged: 0, jobsNew: 0, jobsClosed: 0 });
    expect(await rawCount()).toBe(before);
    expect((await postings())[0]).toMatchObject({ first_seen_at: firstSeen, last_seen_at: clock });
  });

  it("a changed job updates the same posting and keeps the old raw version", async () => {
    const before = await rawCount();
    routes[BOARD_URL] = board({ ...SDE, title: "Software Engineer I (Backend)" }, REMOTE, US_ONLY);
    const summary = await service.runTarget(targetId);
    expect(summary).toMatchObject({ recordsChanged: 1, jobsNew: 0 });
    expect(await rawCount()).toBe(before + 1);
    const all = await postings();
    expect(all).toHaveLength(3);
    expect(all[0]?.title).toBe("Software Engineer I (Backend)");
  });

  it("a removed job closes only after two complete runs without it", async () => {
    routes[BOARD_URL] = board({ ...SDE, title: "Software Engineer I (Backend)" }, REMOTE);
    expect((await service.runTarget(targetId)).jobsClosed).toBe(0);
    expect((await postings())[2]?.status).toBe("open"); // one miss isn't enough

    clock = new Date(clock.getTime() + 60_000);
    expect((await service.runTarget(targetId)).jobsClosed).toBe(1);
    expect((await postings())[2]).toMatchObject({ status: "closed", closed_at: clock });
  });

  it("a job that reappears is reopened, not duplicated", async () => {
    routes[BOARD_URL] = board({ ...SDE, title: "Software Engineer I (Backend)" }, REMOTE, US_ONLY);
    await service.runTarget(targetId);
    const all = await postings();
    expect(all).toHaveLength(3);
    expect(all[2]).toMatchObject({ status: "open", closed_at: null });
  });

  it("an empty listing from a board that had jobs is treated as a glitch: nothing closes", async () => {
    routes[BOARD_URL] = board();
    for (let i = 0; i < 2; i++) {
      clock = new Date(clock.getTime() + 60_000);
      const summary = await service.runTarget(targetId);
      expect(summary).toMatchObject({ status: "succeeded", jobsClosed: 0 });
      expect(summary.error).toMatch(/Empty listing.*closure skipped/);
    }
    expect((await postings()).every((p) => p.status === "open")).toBe(true);
  });

  it("a transient failure backs off and closes nothing", async () => {
    routes[BOARD_URL] = new TransientHttpError("HTTP 503 after 4 attempts", BOARD_URL, 503, null);
    const summary = await service.runTarget(targetId);
    expect(summary).toMatchObject({ status: "failed", error: "HTTP 503 after 4 attempts" });
    const t = await target();
    expect(t).toMatchObject({ health: "failing", consecutive_failures: 1 });
    expect(t.next_run_at.getTime() - clock.getTime()).toBe(15 * 60_000);
    expect((await postings()).every((p) => p.status === "open")).toBe(true);
  });

  it("a changed API shape fails the run loudly instead of closing every job", async () => {
    routes[BOARD_URL] = JSON.stringify({ data: [] });
    const summary = await service.runTarget(targetId);
    expect(summary.status).toBe("failed");
    expect(summary.error).toMatch(/Unexpected response shape/);
    expect((await postings()).every((p) => p.status === "open")).toBe(true);
  });

  it("a blocked board is left alone for a day and marked blocked", async () => {
    routes[BOARD_URL] = new BlockedError("challenge", BOARD_URL, 403, "Cloudflare challenge");
    const summary = await service.runTarget(targetId);
    expect(summary.status).toBe("blocked");
    const t = await target();
    expect(t.health).toBe("blocked");
    expect(t.next_run_at.getTime() - clock.getTime()).toBe(24 * 3_600_000);
    const b = await schema.db
      .selectFrom("ats_board")
      .select("health")
      .where("id", "=", boardId)
      .executeTakeFirstOrThrow();
    expect(b.health).toBe("blocked");
  });

  it("recovers, and marks the board healthy, once the board answers again", async () => {
    routes[BOARD_URL] = board({ ...SDE, title: "Software Engineer I (Backend)" }, REMOTE, US_ONLY);
    expect((await service.runTarget(targetId)).status).toBe("succeeded");
    expect(await target()).toMatchObject({ health: "ok", consecutive_failures: 0, last_error: null });
    const b = await schema.db
      .selectFrom("ats_board")
      .select("health")
      .where("id", "=", boardId)
      .executeTakeFirstOrThrow();
    expect(b.health).toBe("ok");
  });

  it("a board that's gone (404) is marked gone", async () => {
    delete routes[BOARD_URL]; // the fake answers 404 for unknown URLs
    const summary = await service.runTarget(targetId);
    expect(summary.status).toBe("failed");
    const b = await schema.db
      .selectFrom("ats_board")
      .select("health")
      .where("id", "=", boardId)
      .executeTakeFirstOrThrow();
    expect(b.health).toBe("gone");
  });

  it("records every run", async () => {
    const runs = await schema.db.selectFrom("ingestion_run").select(["status"]).orderBy("id").execute();
    expect(runs.map((r) => r.status)).toEqual([
      "succeeded", // first
      "succeeded", // unchanged
      "succeeded", // changed
      "succeeded", // removed, miss 1
      "succeeded", // removed, miss 2 (closed)
      "succeeded", // reappeared
      "succeeded", // empty x2
      "succeeded",
      "failed", // transient
      "failed", // shape
      "blocked",
      "succeeded", // recovered
      "failed", // 404
    ]);
  });

  it("re-tags jobs whose tags came from older rules, from stored data, in batches", async () => {
    await schema.db
      .updateTable("job_posting")
      .set({ level_fit: "intern", level_reason: "stale", role_family: "other", tag_rules_version: 1 })
      .execute();
    expect(await service.retag(2)).toBe(3); // 3 jobs, 2 per batch
    const tags = (await postings()).map((p) => [p.title, p.level_fit, p.role_family, p.tag_rules_version]);
    expect(tags).toEqual([
      ["Software Engineer I (Backend)", "fits", "backend", JOB_TAG_RULES_VERSION],
      ["Backend Engineer", "unstated", "backend", JOB_TAG_RULES_VERSION],
      ["Staff Engineer", "senior", "general", JOB_TAG_RULES_VERSION],
    ]);
    expect(await service.retag()).toBe(0); // nothing left to do
  });

  it("deletes jobs posted over 60 days ago, with their payloads, except ones you applied to, and doesn't store them again", async () => {
    // The board's jobs were all posted on 2026-11-20. Sixty-one days later, they're too old.
    clock = new Date("2027-01-20T10:00:00.000Z");
    routes[BOARD_URL] = board({ ...SDE, title: "Software Engineer I (Backend)" }, REMOTE, US_ONLY);
    // A job you applied to is your history: it's kept whatever its age.
    const applied = (await postings()).find((p) => p.title === "Backend Engineer")!;
    await schema.db
      .insertInto("job_mark")
      .values({ job_posting_id: applied.id, state: "applied", marked_at: clock })
      .execute();

    expect((await service.expire()).deleted).toBe(2);
    expect((await postings()).map((p) => p.title)).toEqual(["Backend Engineer"]);

    // The board still lists them. The next poll must not bring the deleted ones back as new jobs.
    const summary = await service.runTarget(targetId);
    expect(summary).toMatchObject({ status: "succeeded", recordsSeen: 3, tooOld: 2, jobsNew: 0, recordsChanged: 0 });
    expect((await postings()).map((p) => p.title)).toEqual(["Backend Engineer"]);
    // Only the applied job's payloads remain
    expect(await rawCount()).toBeGreaterThan(0);
  });
});
