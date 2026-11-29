import { AddCompanyResponseSchema, BlockedError, CompanyListSchema, TransientHttpError } from "@jobhunter/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHttpServer, type HttpServer } from "../../platform/http/server";
import { createTestSchema, silentLogger, type TestSchema } from "../../test-support/database";
import { createFakeHttp, type FakeRoute } from "../../test-support/fake-http";
import { registerRegistryController } from "./registry.controller";
import { createRegistryRepository } from "./registry.repository";
import { createRegistryService } from "./registry.service";

const NOW = new Date("2026-11-29T10:00:00.000Z");
const HOST = "127.0.0.1:4870";
const ORIGIN = "http://127.0.0.1:4870";

const greenhouseJobs = (total: number) => JSON.stringify({ jobs: new Array<object>(total).fill({}), meta: { total } });

/** Live-looking API responses, keyed by the exact URL the service will request. */
const routes: Record<string, FakeRoute> = {
  "https://boards-api.greenhouse.io/v1/boards/razorpaysoftwareprivatelimited/jobs": greenhouseJobs(23),
  "https://boards-api.greenhouse.io/v1/boards/gitlab/jobs": greenhouseJobs(244),
  "https://www.gitlab-example.com/careers": {
    finalUrl: "https://www.gitlab-example.com/careers/",
    body: `<script src="https://boards.greenhouse.io/embed/job_board/js?for=gitlab"></script>`,
  },
  // Lever: not on the global instance (404, by omission), but present on the EU one.
  "https://api.eu.lever.co/v0/postings/euco?mode=json&limit=1": "[]",
  "https://api.ashbyhq.com/posting-api/job-board/atlan": JSON.stringify({ jobs: [{}, {}] }),
  "https://api.ashbyhq.com/posting-api/job-board/shy": new BlockedError("forbidden", "https://api.ashbyhq.com/x", 403),
  "https://api.ashbyhq.com/posting-api/job-board/flaky": new TransientHttpError(
    "HTTP 503 after 4 attempts",
    "x",
    503,
    null,
  ),
  "https://api.ashbyhq.com/posting-api/job-board/weird": JSON.stringify({ unexpected: true }),
  "https://robots-blocked.example.com/careers": new BlockedError(
    "robots",
    "https://robots-blocked.example.com/careers",
    null,
  ),
  "https://plain.example.com/careers": `<p>Email us at hr@example.com</p>`,
};

describe("registry module", () => {
  let schema: TestSchema;
  let app: HttpServer;
  const http = createFakeHttp(routes);

  beforeAll(async () => {
    schema = await createTestSchema({ migrate: true });
    const service = createRegistryService({ repository: createRegistryRepository(schema.db), http, now: () => NOW });
    app = createHttpServer({
      log: silentLogger,
      policy: { allowedHosts: new Set([HOST]), allowedOrigins: new Set([ORIGIN]) },
    });
    registerRegistryController(app, service);
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await schema.drop();
  });

  const addCompany = async (body: Record<string, unknown>) => {
    const res = await app.inject({
      method: "POST",
      url: "/api/companies",
      headers: { host: HOST, origin: ORIGIN, "content-type": "application/json" },
      payload: JSON.stringify(body),
    });
    return { status: res.statusCode, body: res.json<unknown>() };
  };
  const added = async (name: string, careersUrl: string) => {
    const res = await addCompany({ name, careersUrl });
    expect(res.status).toBe(201);
    return AddCompanyResponseSchema.parse(res.body);
  };

  it("verifies a board given directly as an ATS URL, without fetching any careers page", async () => {
    http.calls.length = 0;
    const result = await added("Razorpay", "https://boards.greenhouse.io/razorpaysoftwareprivatelimited");
    expect(result.boards).toEqual([
      expect.objectContaining({
        provider: "greenhouse",
        boardKey: "razorpaysoftwareprivatelimited",
        outcome: "verified",
        jobCount: 23,
      }),
    ]);
    expect(result.company.boards[0]).toMatchObject({ health: "ok", pollable: true, verifiedAt: NOW.toISOString() });
    expect(http.calls).toEqual(["https://boards-api.greenhouse.io/v1/boards/razorpaysoftwareprivatelimited/jobs"]);
  });

  it("detects an embedded board on a careers page, then verifies it", async () => {
    const result = await added("GitLab", "https://www.gitlab-example.com/careers");
    expect(result.boards).toEqual([
      expect.objectContaining({ boardKey: "gitlab", outcome: "verified", jobCount: 244 }),
    ]);
    expect(result.pageError).toBeNull();
  });

  it("finds a Lever board on the EU instance when the global one says 404", async () => {
    const result = await added("EU Co", "https://jobs.lever.co/euco");
    expect(result.boards[0]).toMatchObject({ provider: "lever", region: "eu", outcome: "verified" });
  });

  it("never saves a board the provider says doesn't exist", async () => {
    const result = await added("Typo Co", "https://jobs.ashbyhq.com/no-such-board");
    expect(result.boards[0]).toMatchObject({ outcome: "not_found" });
    expect(result.company.boards).toEqual([]);
  });

  it("saves a blocked board as blocked, and never works around it", async () => {
    const result = await added("Shy Co", "https://jobs.ashbyhq.com/shy");
    expect(result.boards[0]).toMatchObject({ outcome: "blocked" });
    expect(result.company.boards[0]).toMatchObject({ health: "blocked" });
  });

  it("keeps a board unverified when the API is temporarily down or answers oddly", async () => {
    const flaky = await added("Flaky Co", "https://jobs.ashbyhq.com/flaky");
    expect(flaky.boards[0]).toMatchObject({ outcome: "unreachable", message: "HTTP 503 after 4 attempts" });
    expect(flaky.company.boards[0]).toMatchObject({ health: "unknown", verifiedAt: null });

    const weird = await added("Weird Co", "https://jobs.ashbyhq.com/weird");
    expect(weird.boards[0]).toMatchObject({
      outcome: "unreachable",
      message: "Unexpected response from the provider's API",
    });
  });

  it("records SmartRecruiters and Workday boards as blind spots, without contacting them", async () => {
    http.calls.length = 0;
    const swiggy = await added("Swiggy", "https://jobs.smartrecruiters.com/SWIGGY/744000164171864");
    expect(swiggy.boards[0]).toMatchObject({
      outcome: "not_pollable",
      message: expect.stringMatching(/robots\.txt/) as unknown,
    });
    expect(swiggy.company.boards[0]).toMatchObject({ pollable: false });

    const nvidia = await added("NVIDIA", "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite");
    expect(nvidia.boards[0]).toMatchObject({
      boardKey: "nvidia.wd5/NVIDIAExternalCareerSite",
      outcome: "not_pollable",
    });
    expect(http.calls).toEqual([]);
  });

  it("explains a careers page that blocks automated access, but still saves the company", async () => {
    const result = await added("Robots Co", "https://robots-blocked.example.com/careers");
    expect(result.boards).toEqual([]);
    expect(result.pageError).toMatch(/robots\.txt.*Paste the ATS board URL/);
    expect(result.company.name).toBe("Robots Co");
  });

  it("saves a company with no detectable ATS, and says what to do instead", async () => {
    const result = await added("Plain Co", "https://plain.example.com/careers");
    expect(result).toMatchObject({ boards: [], pageError: null });
    expect(result.hint).toMatch(/JavaScript.*Paste a link to one of the company's job postings/);
  });

  it("gives no hint when a board was found", async () => {
    const result = await added("Atlan", "https://jobs.ashbyhq.com/atlan");
    expect(result.hint).toBeNull();
  });

  it("refuses to give one company's board to another", async () => {
    const result = await added("Razorpay Impostor", "https://boards.greenhouse.io/razorpaysoftwareprivatelimited");
    expect(result.boards[0]).toMatchObject({ outcome: "owned_by_other_company" });
  });

  it("treats a re-add of the same company as an update, not a duplicate", async () => {
    await added("Ather Energy", "https://plain.example.com/careers");
    await added("Ather Energy Pvt Ltd", "https://plain.example.com/careers");
    const list = CompanyListSchema.parse(
      (await app.inject({ method: "GET", url: "/api/companies", headers: { host: HOST } })).json(),
    );
    expect(list.companies.filter((c) => c.name.startsWith("Ather"))).toHaveLength(1);
  });

  it.each([
    [{ name: "", careersUrl: "https://x.com" }],
    [{ name: "X", careersUrl: "not a url" }],
    [{ name: "X", careersUrl: "ftp://x.com" }],
    [{ name: "X", careersUrl: "https://x.com", segment: "unicorn" }],
  ])("rejects invalid input %o with 400", async (body) => {
    expect((await addCompany(body)).status).toBe(400);
  });
});

describe("registry seed import", () => {
  let schema: TestSchema;

  beforeAll(async () => {
    schema = await createTestSchema({ migrate: true });
  });
  afterAll(async () => {
    await schema.drop();
  });

  it("verifies every board, reports failures, and never lets one failure stop the rest", async () => {
    const http = createFakeHttp({
      "https://boards-api.greenhouse.io/v1/boards/stripe/jobs": JSON.stringify({ jobs: [{}], meta: { total: 771 } }),
      "https://api.ashbyhq.com/posting-api/job-board/flaky": new TransientHttpError("HTTP 503", "x", 503, null),
    });
    const service = createRegistryService({ repository: createRegistryRepository(schema.db), http, now: () => NOW });

    const results = await service.importSeed([
      { name: "Stripe", segment: "mnc_india", boardUrl: "https://boards.greenhouse.io/stripe" },
      { name: "Typo Co", segment: "indian", boardUrl: "https://jobs.lever.co/no-such-site" },
      { name: "Flaky Co", segment: "remote_first", boardUrl: "https://jobs.ashbyhq.com/flaky" },
      { name: "Swiggy", segment: "indian", boardUrl: "https://careers.smartrecruiters.com/SWIGGY" },
      { name: "Nobody", segment: "indian", boardUrl: "https://plain.example.com/careers" }, // unknown URL: fetch -> 404
    ]);

    expect(results.map((r) => [r.name, r.boards.map((b) => b.outcome)])).toEqual([
      ["Stripe", ["verified"]],
      ["Typo Co", ["not_found"]], // 404 on both the global and EU instances: not saved
      ["Flaky Co", ["unreachable"]],
      ["Swiggy", ["not_pollable"]], // a known blind spot, recorded without contacting SmartRecruiters
      ["Nobody", []],
    ]);
    expect(results[0]?.boards[0]?.jobCount).toBe(771);
    expect(results[4]?.note).toMatch(/HTTP 404/);

    const saved = await createRegistryService({
      repository: createRegistryRepository(schema.db),
      http,
      now: () => NOW,
    }).listCompanies();
    expect(saved.find((c) => c.name === "Typo Co")?.boards).toEqual([]);
    expect(saved.find((c) => c.name === "Stripe")?.segment).toBe("mnc_india");
  });
});
