import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestSchema, type TestSchema } from "../../test-support/database";
import { createCatalogRepository, type CatalogRepository } from "./catalog.repository";

describe("catalog repository", () => {
  let schema: TestSchema;
  let repo: CatalogRepository;
  const T0 = new Date("2026-11-29T10:00:00Z");
  const minutes = (n: number) => new Date(T0.getTime() + n * 60_000);

  beforeAll(async () => {
    schema = await createTestSchema({ migrate: true });
    repo = createCatalogRepository(schema.db);
  });
  afterAll(async () => {
    await schema.drop();
  });

  it("upserts targets by connector + config, regardless of key order", async () => {
    const a = await repo.upsertTarget(
      {
        connectorId: "himalayas",
        atsBoardId: null,
        config: { country: "IN", query: "software engineer" },
        label: "Himalayas: India",
        intervalMinutes: 480,
      },
      T0,
    );
    const b = await repo.upsertTarget(
      {
        connectorId: "himalayas",
        atsBoardId: null,
        config: { query: "software engineer", country: "IN" },
        label: "Himalayas: India (renamed)",
        intervalMinutes: 360,
      },
      T0,
    );
    expect(b.id).toBe(a.id);
    expect(b).toMatchObject({ label: "Himalayas: India (renamed)", interval_minutes: 360 });
    expect(b.config).toEqual({ country: "IN", query: "software engineer" });
  });

  it("lists only enabled targets that are due, oldest first", async () => {
    const due = await repo.upsertTarget(
      {
        connectorId: "t",
        atsBoardId: null,
        config: { n: 1 },
        label: "due",
        intervalMinutes: 60,
      },
      T0,
    );
    const later = await repo.upsertTarget(
      {
        connectorId: "t",
        atsBoardId: null,
        config: { n: 2 },
        label: "later",
        intervalMinutes: 60,
      },
      T0,
    );
    const disabled = await repo.upsertTarget(
      {
        connectorId: "t",
        atsBoardId: null,
        config: { n: 3 },
        label: "off",
        intervalMinutes: 60,
      },
      T0,
    );
    await schema.db
      .updateTable("source_target")
      .set({ next_run_at: minutes(-5) })
      .where("id", "=", due.id)
      .execute();
    await schema.db
      .updateTable("source_target")
      .set({ next_run_at: minutes(30) })
      .where("id", "=", later.id)
      .execute();
    await schema.db
      .updateTable("source_target")
      .set({ next_run_at: minutes(-60), enabled: false })
      .where("id", "=", disabled.id)
      .execute();

    const ids = (await repo.listDueTargets(T0, 100)).map((t) => t.id);
    expect(ids).toContain(due.id);
    expect(ids).not.toContain(later.id);
    expect(ids).not.toContain(disabled.id);
  });

  it("records a run's lifecycle and the target's health", async () => {
    const target = await repo.upsertTarget(
      {
        connectorId: "t",
        atsBoardId: null,
        config: { n: 10 },
        label: "x",
        intervalMinutes: 120,
      },
      T0,
    );
    const runId = await repo.startRun(target.id, T0);
    await repo.finishRun(runId, {
      status: "succeeded",
      finishedAt: minutes(1),
      pages: 2,
      recordsSeen: 40,
      recordsChanged: 3,
      jobsNew: 2,
      jobsClosed: 1,
      error: null,
    });
    expect(await repo.getRun(runId)).toMatchObject({ status: "succeeded", records_seen: 40, jobs_new: 2 });

    await repo.recordTargetFailure(target.id, {
      at: minutes(2),
      error: "HTTP 503",
      health: "failing",
      nextRunAt: minutes(32),
    });
    await repo.recordTargetFailure(target.id, {
      at: minutes(3),
      error: "HTTP 503",
      health: "failing",
      nextRunAt: minutes(63),
    });
    let row = (await repo.listTargets()).find((t) => t.id === target.id);
    expect(row).toMatchObject({ health: "failing", consecutive_failures: 2, last_error: "HTTP 503" });

    await repo.recordTargetSuccess(target.id, minutes(4), minutes(124));
    row = (await repo.listTargets()).find((t) => t.id === target.id);
    expect(row).toMatchObject({ health: "ok", consecutive_failures: 0, last_error: null, last_ok_at: minutes(4) });
  });
});

/** The schema itself must make duplicate postings impossible, whatever the application code does. */
describe("job_posting constraints", () => {
  let schema: TestSchema;
  beforeAll(async () => {
    schema = await createTestSchema({ migrate: true });
  });
  afterAll(async () => {
    await schema.drop();
  });

  let n = 0;
  const posting = (over: Record<string, unknown> = {}) => ({
    company_name: "Razorpay",
    title: "Software Engineer I",
    normalized_title: "software engineer i",
    locations: "[]",
    apply_url: `https://example.com/apply/${++n}`,
    content_hash: `h${n}`,
    ...over,
  });
  const insert = (row: Record<string, unknown>) =>
    schema.db
      .insertInto("job_posting")
      .values(row as never)
      .execute();
  const ats = { ats_provider: "greenhouse", ats_board_key: "razorpay", ats_job_id: "123" };

  it("rejects the same ATS job twice", async () => {
    await insert(posting(ats));
    await expect(insert(posting(ats))).rejects.toThrow(/job_posting_ats_identity/);
  });

  it("allows many postings without an ATS identity (leads)", async () => {
    await insert(posting());
    await insert(posting());
  });

  it("rejects a partial ATS identity", async () => {
    await expect(insert(posting({ ats_provider: "lever", ats_board_key: "cred" }))).rejects.toThrow(
      /job_posting_ats_identity_complete/,
    );
  });

  it("rejects the same canonical URL twice", async () => {
    await insert(posting({ canonical_url: "https://jobs.lever.co/cred/abc" }));
    await expect(insert(posting({ canonical_url: "https://jobs.lever.co/cred/abc" }))).rejects.toThrow(
      /job_posting_canonical_url/,
    );
  });

  it("only accepts known location-fit values", async () => {
    await expect(insert(posting({ location_fit: "maybe" }))).rejects.toThrow(/location_fit/);
  });

  it("makes title, company and description searchable", async () => {
    await insert(
      posting({ title: "Backend Engineer", company_name: "Zeta", description_text: "Build payment systems in Go" }),
    );
    const hits = await schema.db
      .selectFrom("job_posting")
      .select("title")
      // Every term must match. Synonyms such as golang = Go come from the skill dictionary in Phase 2, not from Postgres.
      .where(sql<boolean>`search_tsv @@ plainto_tsquery('english', ${"payment systems go"})`)
      .execute();
    expect(hits.map((h) => h.title)).toEqual(["Backend Engineer"]);
  });
});
