import { describe, expect, it } from "vitest";
import { NormalizedJobSchema, type NormalizedJob } from "../catalog/job";
import { classifyLocationFit } from "../catalog/location";
import { ashbyConnector } from "./ashby";
import type { FetchContext, JobSourceConnector } from "./connector";
import ashbyFixture from "./fixtures/ashby-atlan.json";
import leverFixture from "./fixtures/lever-zeta.json";
import type { HttpPort } from "./http";
import { employmentTypeOf, leverConnector } from "./lever";

/** Fixtures: real postings from the live APIs (Zeta on Lever, Atlan on Ashby), 2026-11-29, descriptions trimmed. */

function ctx(bodies: Record<string, string>, requested: string[] = []): FetchContext {
  const http: HttpPort = {
    get(url) {
      requested.push(url);
      const body = bodies[url];
      return body
        ? Promise.resolve({ status: 200, url, headers: {}, body })
        : Promise.reject(new Error(`no fixture for ${url}`));
    },
  };
  return { http, signal: new AbortController().signal, now: () => new Date("2026-11-29T10:00:00Z") };
}

async function normalizeAll<C, K>(
  connector: JobSourceConnector<C, K>,
  c: FetchContext,
  config: C,
): Promise<NormalizedJob[]> {
  const page = await connector.fetchPage(c, config, null);
  return page.records.map((r) => {
    const result = connector.normalize(r, config, { companyName: null });
    if (!result.ok) throw new Error(result.reason);
    return NormalizedJobSchema.parse(result.job);
  });
}

describe("lever connector", () => {
  const config = { boardKey: "zeta", region: "global" as const };
  const firstPage = "https://api.lever.co/v0/postings/zeta?mode=json&skip=0&limit=100";

  it("paginates with skip/limit, stopping at a short page", async () => {
    const full = JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ id: `p${i}` })));
    const requested: string[] = [];
    const c = ctx(
      {
        [firstPage]: full,
        "https://api.lever.co/v0/postings/zeta?mode=json&skip=100&limit=100": JSON.stringify([{ id: "last" }]),
      },
      requested,
    );
    const first = await leverConnector.fetchPage(c, config, null);
    expect(first.next).toBe(100);
    const second = await leverConnector.fetchPage(c, config, first.next);
    expect(second.next).toBeNull();
    expect(second.records.map((r) => r.externalId)).toEqual(["last"]);
  });

  it("uses the EU instance for EU boards", async () => {
    const requested: string[] = [];
    await leverConnector.fetchPage(ctx({}, requested), { boardKey: "acme", region: "eu" }, null).catch(() => undefined);
    expect(requested[0]).toMatch(/^https:\/\/api\.eu\.lever\.co\/v0\/postings\/acme/);
  });

  it("normalizes real Zeta postings, combining text with Lever's country and workplace type", async () => {
    const jobs = await normalizeAll(leverConnector, ctx({ [firstPage]: JSON.stringify(leverFixture) }), config);
    expect(jobs.map((j) => [j.title, classifyLocationFit(j)])).toEqual([
      ["Analyst II - SIEM/SecOps", "india"], // "Hyderabad"
      ["Associate Director - Legal", "india"], // "Mumbai / Bangalore"
      ["Director -  Product and Solutions Engineering", "mismatch"], // "East Coast", country US, remote
    ]);
    const [hyderabad, , eastCoast] = jobs;
    expect(hyderabad).toMatchObject({
      ats: { provider: "lever", boardKey: "zeta", jobId: "38accd53-250f-4e8f-b635-261f31f78b65" },
      companyName: "zeta",
      workplaceType: "onsite",
      employmentType: "full_time",
      applyUrl: "https://jobs.lever.co/zeta/38accd53-250f-4e8f-b635-261f31f78b65",
    });
    expect(hyderabad?.descriptionHtml).toContain("<h3>"); // the headed lists are kept
    expect(eastCoast).toMatchObject({
      workplaceType: "remote",
      remoteEligibility: { kind: "countries", countries: ["US"] },
    });
  });

  it.each([
    ["full time", "full_time"],
    ["Full Time Employee", "full_time"],
    ["On-roll", "full_time"],
    ["Contractual", "contract"],
    ["Consultant", "contract"],
    ["Intern", "internship"],
    ["Part-time", "part_time"],
    [null, null],
  ] as const)("commitment %j -> %j", (commitment, expected) => {
    expect(employmentTypeOf(commitment)).toBe(expected);
  });

  it("treats Paytm's 0-0 salary as missing, and keeps a real one", () => {
    const base = {
      id: "x",
      text: "SDE",
      hostedUrl: "https://jobs.lever.co/paytm/x",
      categories: { location: "Noida" },
    };
    const zero = leverConnector.normalize(
      {
        externalId: "x",
        payload: { ...base, salaryRange: { min: 0, max: 0, currency: "INR", interval: "per-year-salary" } },
      },
      config,
      { companyName: null },
    );
    const real = leverConnector.normalize(
      {
        externalId: "x",
        payload: { ...base, salaryRange: { min: 1200000, max: 1800000, currency: "INR", interval: "per-year-salary" } },
      },
      config,
      { companyName: null },
    );
    expect(zero.ok && zero.job.compensation).toBeNull();
    expect(real.ok && real.job.compensation).toEqual({ min: 1200000, max: 1800000, currency: "INR", period: "year" });
  });
});

describe("ashby connector", () => {
  const config = { boardKey: "atlan" };
  const url = "https://api.ashbyhq.com/posting-api/job-board/atlan?includeCompensation=true";

  it("normalizes real Atlan jobs, using isRemote and the postal address", async () => {
    const jobs = await normalizeAll(ashbyConnector, ctx({ [url]: JSON.stringify(ashbyFixture) }), config);
    expect(jobs.map((j) => [j.title, classifyLocationFit(j)])).toEqual([
      ["Staff Software Engineer - Infrastructure", "remote_india"], // "India", remote
      ["Enterprise Account Executive - SF/Bay Area", "mismatch"], // San Francisco, US, remote
      ["Senior Sales Engineer", "mismatch"], // "United States"
    ]);
    expect(jobs[0]).toMatchObject({
      ats: { provider: "ashby", boardKey: "atlan", jobId: "20fe5046-b287-40f6-990f-842ad75526e5" },
      workplaceType: "remote",
      employmentType: "full_time",
      applyUrl: "https://jobs.ashbyhq.com/atlan/20fe5046-b287-40f6-990f-842ad75526e5",
    });
    expect(jobs[0]?.postedAt?.toISOString()).toBe("2026-10-23T14:44:45.243Z");
  });

  it("skips unlisted jobs, which the employer shares only by direct link", async () => {
    const body = JSON.stringify({
      jobs: [
        { id: "a", title: "Listed", jobUrl: "https://jobs.ashbyhq.com/x/a", isListed: true },
        { id: "b", title: "Hidden", jobUrl: "https://jobs.ashbyhq.com/x/b", isListed: false },
      ],
    });
    const page = await ashbyConnector.fetchPage(ctx({ [url]: body }), config, null);
    expect(page.records.map((r) => r.externalId)).toEqual(["a"]);
  });

  it("reads salary compensation when the employer publishes it", () => {
    const result = ashbyConnector.normalize(
      {
        externalId: "c",
        payload: {
          id: "c",
          title: "SDE 1",
          jobUrl: "https://jobs.ashbyhq.com/x/c",
          compensation: {
            summaryComponents: [
              { compensationType: "EquityPercentage", minValue: 0.1, maxValue: 0.2 },
              {
                compensationType: "Salary",
                interval: "1 YEAR",
                currencyCode: "INR",
                minValue: 1500000,
                maxValue: 2200000,
              },
            ],
          },
        },
      },
      config,
      { companyName: "Acme" },
    );
    expect(result.ok && result.job.compensation).toEqual({
      min: 1500000,
      max: 2200000,
      currency: "INR",
      period: "year",
    });
  });
});
