import {
  JOB_TAG_RULES_VERSION,
  JobDetailSchema,
  JobListResponseSchema,
  SourcesResponseSchema,
  tagJob,
  VisitResponseSchema,
} from "@jobhunter/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHttpServer, type HttpServer } from "../../platform/http/server";
import { createTestSchema, silentLogger, type TestSchema } from "../../test-support/database";
import { createRegistryRepository } from "../registry/registry.repository";
import { createCatalogRepository, type PostingInput } from "./catalog.repository";
import { registerJobsController } from "./jobs.controller";
import { createJobsRepository } from "./jobs.repository";
import { createJobsService } from "./jobs.service";

const T0 = new Date("2026-11-29T10:00:00.000Z");
const HOST = "127.0.0.1:4870";
const ORIGIN = "http://127.0.0.1:4870";
const hours = (n: number) => new Date(T0.getTime() + n * 3_600_000);

let n = 0;
/** Tags come from the real rules, as at ingest, unless a test overrides them. */
const posting = (over: Partial<PostingInput>): PostingInput => {
  const job = { ...defaults(), ...over };
  return { ...job, tags: over.tags ?? { ...tagJob(job), rulesVersion: JOB_TAG_RULES_VERSION } };
};
const defaults = (): Omit<PostingInput, "tags"> => ({
  companyId: null,
  companyName: "Acme",
  title: "Software Engineer I",
  normalizedTitle: "software engineer i",
  descriptionHtml: "<p>Build things</p>",
  descriptionText: "Build things",
  locations: [{ raw: "Bengaluru", city: "Bengaluru", region: null, countryCode: "IN" }],
  workplaceType: null,
  remoteEligibility: null,
  employmentType: "full_time",
  compensation: null,
  locationFit: "india",
  postedAt: null,
  expiresAt: null,
  applyUrl: `https://jobs.lever.co/acme/${++n}`,
  canonicalUrl: null,
  ats: { provider: "lever", boardKey: "acme", jobId: String(n) },
  isLead: false,
  contentHash: `h${n}`,
});

describe("jobs API (read side, against Postgres)", () => {
  let schema: TestSchema;
  let app: HttpServer;
  let clock = T0;

  beforeAll(async () => {
    schema = await createTestSchema({ migrate: true });
    const catalog = createCatalogRepository(schema.db);
    const registry = createRegistryRepository(schema.db);

    // Companies: one polled, one stuck on Workday, one with no board at all.
    const acme = await registry.upsertCompany({ name: "Acme", normalizedName: "acme" });
    const nvidia = await registry.upsertCompany({ name: "NVIDIA", normalizedName: "nvidia" });
    await registry.upsertCompany({ name: "Eternal", normalizedName: "eternal" });
    const board = await registry.upsertBoard({
      companyId: acme.id,
      provider: "lever",
      boardKey: "acme",
      region: "global",
      detectedFrom: "t",
    });
    await registry.upsertBoard({
      companyId: nvidia.id,
      provider: "workday",
      boardKey: "nvidia.wd5/Ext",
      region: "global",
      detectedFrom: "t",
    });

    const leverTarget = await catalog.upsertTarget(
      {
        connectorId: "lever",
        atsBoardId: board.id,
        config: { boardKey: "acme" },
        label: "Acme · lever",
        intervalMinutes: 120,
      },
      T0,
    );
    const feedTarget = await catalog.upsertTarget(
      {
        connectorId: "himalayas",
        atsBoardId: null,
        config: { query: "x" },
        label: "Himalayas · x",
        intervalMinutes: 240,
      },
      T0,
    );
    await catalog.recordTargetSuccess(leverTarget.id, hours(-1), hours(1));
    // The feed hasn't succeeded for two days: it should show as stale.
    await catalog.recordTargetSuccess(feedTarget.id, hours(-48), hours(1));

    const add = async (
      p: PostingInput,
      at: Date,
      target = leverTarget.id,
      attribution: { label: string; href: string } | null = null,
    ) => {
      const { id } = await catalog.upsertPosting(
        { ...p, companyId: p.companyName === "Acme" ? acme.id : null },
        at,
        null,
      );
      const rawId = await catalog.insertRawRecord(target, `x${id}`, `h${id}`, "{}", at);
      await catalog.upsertListing(
        {
          postingId: id,
          targetId: target,
          externalId: `x${id}`,
          rawId,
          matchMethod: "ats_identity",
          sourceUrl: p.applyUrl,
          applyVia: attribution ? "source_link" : "employer",
          attribution,
        },
        at,
      );
      return id;
    };
    await add(posting({ title: "Software Engineer I", descriptionText: "Go and Kafka payments" }), hours(-30));
    await add(
      posting({
        title: "Backend Developer",
        locationFit: "remote_india",
        workplaceType: "remote",
        locations: [{ raw: "India", city: null, region: null, countryCode: "IN" }],
      }),
      hours(-2),
    );
    await add(
      posting({ title: "SDE-1 (Remote)", locationFit: "unknown", workplaceType: "remote", locations: [] }),
      hours(-1),
    );
    await add(
      posting({
        title: "Backend Engineer, Payments",
        locationFit: "mismatch",
        locations: [{ raw: "San Francisco", city: "San Francisco", region: null, countryCode: "US" }],
      }),
      hours(-1),
    );
    await add(posting({ title: "Account Executive" }), hours(-1));
    await add(posting({ title: "Senior Backend Engineer" }), hours(-3));
    await add(posting({ title: "Software Engineer Intern" }), hours(-3));
    await add(posting({ title: "Technical Support Engineer" }), hours(-3));
    // QA roles (hidden by default) for sorting and age: seen order and posted order differ.
    await add(posting({ title: "QA Engineer, Posted Last Week", postedAt: hours(-24 * 7) }), hours(-0.2));
    await add(posting({ title: "QA Engineer, No Posting Date" }), hours(-3));
    await add(posting({ title: "QA Engineer, Posted 40 Days Ago", postedAt: hours(-24 * 40) }), hours(-4));
    await add(
      posting({
        title: "Frontend Engineer",
        companyName: "Spreetail",
        ats: null,
        canonicalUrl: "https://himalayas.app/companies/s/jobs/fe",
        applyUrl: "https://himalayas.app/companies/s/jobs/fe?utm_source=api",
        locationFit: "remote_india",
        workplaceType: "remote",
        remoteEligibility: { kind: "countries", countries: ["IN"] },
        locations: [{ raw: "India", city: null, region: null, countryCode: "IN" }],
      }),
      hours(-0.5),
      feedTarget.id,
      { label: "Himalayas", href: "https://himalayas.app" },
    );

    app = createHttpServer({
      log: silentLogger,
      policy: { allowedHosts: new Set([HOST]), allowedOrigins: new Set([ORIGIN]) },
    });
    registerJobsController(app, createJobsService({ repository: createJobsRepository(schema.db), now: () => clock }));
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await schema.drop();
  });

  const list = async (qs = "") => {
    const res = await app.inject({ method: "GET", url: `/api/jobs${qs}`, headers: { host: HOST } });
    expect(res.statusCode).toBe(200);
    return JobListResponseSchema.parse(res.json());
  };
  const titles = (r: { jobs: { title: string }[] }) => r.jobs.map((j) => j.title);

  it("by default shows India, remote-India and unknown jobs, newest first, and counts hidden mismatches", async () => {
    const r = await list();
    // Best match first: Software Engineer I 97, SDE-1 88, Backend Developer 83, Frontend Engineer 73 (unknown company)
    expect(titles(r)).toEqual(["Software Engineer I", "SDE-1 (Remote)", "Backend Developer", "Frontend Engineer"]);
    // The SQL sort and the score shown agree
    const scores = r.jobs.map((j) => j.match.score);
    expect(scores).toEqual([97, 88, 83, 73]);
    expect(r.jobs[0]?.match.parts.map((p) => p.label)).toEqual([
      "SDE-1 level",
      "Software engineer",
      "In India",
      "Company you track",
      "Posted in the last 3 days",
    ]);
    expect(r.fitCounts).toEqual({ india: 1, remote_india: 2, unknown: 1, mismatch: 1 }); // the mismatch is visible as a count
    expect(r.total).toBe(4);
  });

  it("by default shows SDE-1, stretch and unstated software roles, and counts what each filter hides", async () => {
    const r = await list();
    // Each facet's counts apply every other filter: these are the software jobs in the default locations.
    expect(r.levelCounts).toEqual({ fits: 2, stretch: 0, unstated: 2, senior: 1, intern: 1 });
    // ...and these are the default-level jobs in the default locations.
    expect(r.roleCounts).toEqual({
      general: 2, // Software Engineer I, SDE-1
      backend: 1,
      frontend: 1,
      fullstack: 0,
      data_ml: 0,
      unclear: 0,
      mobile: 0,
      devops: 0,
      systems: 0,
      security: 0,
      solutions: 1, // Technical Support Engineer
      ai_gig: 0,
      other: 1, // Account Executive
      qa: 2, // the 40-day-old QA job is archived, so the age filter leaves it out
    });
  });

  it("shows senior roles, internships, other roles and mismatches when asked", async () => {
    expect(titles(await list("?level=senior"))).toEqual(["Senior Backend Engineer"]);
    expect(titles(await list("?level=intern"))).toEqual(["Software Engineer Intern"]);
    expect(titles(await list("?role=solutions,other"))).toEqual(["Account Executive", "Technical Support Engineer"]);
    expect(titles(await list("?fit=mismatch"))).toEqual(["Backend Engineer, Payments"]);
  });

  it("sorts by posting date by default, falling back to first seen, and by first seen on request", async () => {
    expect(titles(await list("?role=qa&sort=posted"))).toEqual([
      "QA Engineer, No Posting Date",
      "QA Engineer, Posted Last Week",
    ]);
    expect(titles(await list("?role=qa&sort=seen"))).toEqual([
      "QA Engineer, Posted Last Week", // first seen 12 minutes ago, though posted a week ago
      "QA Engineer, No Posting Date",
    ]);
  });

  it("archives jobs posted 30 to 60 days ago: hidden by default, counted, one click away", async () => {
    const r = await list("?role=qa");
    expect(r.ageCounts).toEqual({ current: 2, archived: 1 });
    const archived = await list("?role=qa&age=archived");
    expect(titles(archived)).toEqual(["QA Engineer, Posted 40 Days Ago"]);
    expect(archived.jobs[0]).toMatchObject({ archived: true, postedAt: hours(-24 * 40).toISOString() });
    expect(titles(await list("?role=qa&age=current,archived"))).toHaveLength(3);
  });

  it("ranks for what you're looking for: QA roles first when you look for QA", async () => {
    expect(titles(await list("?role=qa,general"))[0]).toBe("Software Engineer I");
    expect(titles(await list("?role=qa,general&roleTargets=qa"))[0]).toBe("QA Engineer, No Posting Date");
    // Several choices: each job gets the best of them, so the QA job and the SDE-1 job both rank high
    expect(titles(await list("?role=qa,general&roleTargets=qa,software")).slice(0, 2)).toEqual([
      "Software Engineer I",
      "SDE-1 (Remote)",
    ]);
  });

  it("marks jobs applied or hidden: they leave the list to review, counted, and come back on request", async () => {
    const mark = (id: number, body: unknown, origin = ORIGIN) =>
      app.inject({
        method: "POST",
        url: `/api/jobs/${id}/mark`,
        headers: { host: HOST, origin, "content-type": "application/json" },
        payload: JSON.stringify(body),
      });
    const before = await list();
    const [first, second] = before.jobs;
    expect(before.statusCounts).toEqual({ none: 4, applied: 0, hidden: 0 });

    expect((await mark(first!.id, { mark: "applied" })).json()).toEqual({ id: first!.id, mark: "applied" });
    expect((await mark(second!.id, { mark: "hidden" })).statusCode).toBe(200);
    const after = await list();
    expect(titles(after)).not.toContain(first!.title);
    expect(titles(after)).not.toContain(second!.title);
    expect(after.statusCounts).toEqual({ none: 2, applied: 1, hidden: 1 });
    expect((await list("?status=applied")).jobs.map((j) => [j.title, j.mark])).toEqual([[first!.title, "applied"]]);

    expect((await mark(second!.id, { mark: null })).json()).toEqual({ id: second!.id, mark: null }); // undo
    expect(titles(await list())).toContain(second!.title);
    await mark(first!.id, { mark: null });

    expect((await mark(999999, { mark: "hidden" })).statusCode).toBe(404);
    expect((await mark(first!.id, { mark: "maybe" })).statusCode).toBe(400);
    expect((await mark(first!.id, { mark: "hidden" }, "https://evil.example")).statusCode).toBe(403); // cross-site
  });

  it("explains each job's level", async () => {
    const sde1 = (await list()).jobs.find((j) => j.title === "SDE-1 (Remote)");
    expect(sde1).toMatchObject({ levelFit: "fits", levelReason: 'Title says "SDE-1"', roleFamily: "general" });
  });

  it("searches title, company and description", async () => {
    expect(titles(await list("?q=kafka"))).toEqual(["Software Engineer I"]);
    expect(titles(await list("?q=spreetail"))).toEqual(["Frontend Engineer"]);
  });

  it("labels locations for scanning and carries source attribution", async () => {
    const r = await list();
    const fe = r.jobs.find((j) => j.title === "Frontend Engineer");
    expect(fe).toMatchObject({ locationLabel: "Remote (India)", companyName: "Spreetail", companyId: null });
    expect(fe?.sources).toEqual([
      {
        label: "Himalayas · x",
        connector: "himalayas",
        attribution: { label: "Himalayas", href: "https://himalayas.app" },
      },
    ]);
    // Apply keeps the source's link, as its terms require.
    expect(fe?.applyUrl).toBe("https://himalayas.app/companies/s/jobs/fe?utm_source=api");
  });

  it("returns a job's detail with provenance, and 404 for unknown ids", async () => {
    const id = (await list("?q=kafka")).jobs[0]!.id;
    const res = await app.inject({ method: "GET", url: `/api/jobs/${id}`, headers: { host: HOST } });
    const job = JobDetailSchema.parse(res.json());
    expect(job).toMatchObject({ status: "open", descriptionHtml: "<p>Build things</p>", employmentType: "full_time" });
    expect(job.listings).toEqual([
      expect.objectContaining({ label: "Acme · lever", applyVia: "employer", removedAt: null }),
    ]);

    expect((await app.inject({ method: "GET", url: "/api/jobs/999999", headers: { host: HOST } })).statusCode).toBe(
      404,
    );
    expect((await app.inject({ method: "GET", url: "/api/jobs/abc", headers: { host: HOST } })).statusCode).toBe(400);
  });

  it("rejects a malformed query instead of guessing", async () => {
    for (const qs of [
      "fit=everywhere",
      "level=expert",
      "role=",
      "role=software,chef",
      "age=ancient",
      "sort=random",
      "levelTargets=junior",
      "roleTargets=chef",
      "roleTargets=",
    ]) {
      const res = await app.inject({ method: "GET", url: `/api/jobs?${qs}`, headers: { host: HOST } });
      expect(res.statusCode, qs).toBe(400);
    }
  });

  it("keeps 'new since your last visit' stable within a visit and moves it on the next one", async () => {
    const visit = async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/visits",
        headers: { host: HOST, origin: ORIGIN, "content-type": "application/json" },
        payload: "{}",
      });
      expect(res.statusCode).toBe(200);
      return VisitResponseSchema.parse(res.json()).since;
    };
    clock = hours(0);
    expect(await visit()).toBeNull(); // first visit ever
    clock = hours(0.2);
    expect(await visit()).toBeNull(); // a refresh is the same visit
    clock = hours(5);
    expect(await visit()).toBe(hours(0.2).toISOString()); // a new visit: new since the last one
    clock = hours(5.1);
    expect(await visit()).toBe(hours(0.2).toISOString());
  });

  it("reports source health, staleness and blind spots", async () => {
    clock = T0;
    const res = await app.inject({ method: "GET", url: "/api/sources", headers: { host: HOST } });
    const s = SourcesResponseSchema.parse(res.json());
    expect(s.sources.map((x) => [x.label, x.health, x.stale, x.openJobs])).toEqual([
      ["Acme · lever", "ok", false, 11],
      ["Himalayas · x", "ok", true, 1], // last success 48 h ago
    ]);
    expect(s.blindSpots.map((b) => [b.companyName, b.provider])).toEqual([
      ["Eternal", null],
      ["NVIDIA", "workday"],
    ]);
    expect(s.blindSpots[1]?.reason).toMatch(/Workday has no official public job API/);
  });
});
