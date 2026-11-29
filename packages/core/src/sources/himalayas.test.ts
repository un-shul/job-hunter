import { describe, expect, it } from "vitest";
import { NormalizedJobSchema } from "../catalog/job";
import { classifyLocationFit, timezoneFit } from "../catalog/location";
import type { FetchContext } from "./connector";
import fixture from "./fixtures/himalayas-search.json";
import { himalayasConnector } from "./himalayas";
import type { HttpPort } from "./http";

/** Real Himalayas jobs from the live API (2026-11-29), descriptions trimmed. */
const config = { query: "software engineer", country: "IN" };

function ctx(requested: string[] = []): FetchContext {
  const http: HttpPort = {
    get(url) {
      requested.push(url);
      return Promise.resolve({ status: 200, url, headers: {}, body: JSON.stringify(fixture) });
    },
  };
  return { http, signal: new AbortController().signal, now: () => new Date("2026-11-29T10:00:00Z") };
}

describe("himalayas connector", () => {
  it("requests page 1 only, newest first: robots.txt disallows paging", async () => {
    const requested: string[] = [];
    const page = await himalayasConnector.fetchPage(ctx(requested), config, null);
    expect(requested).toEqual(["https://himalayas.app/jobs/api/search?q=software+engineer&country=IN&sort=recent"]);
    expect(requested[0]).not.toMatch(/page=/);
    expect(page.next).toBeNull();
  });

  it("normalizes real jobs and decides India eligibility from restrictions", async () => {
    const page = await himalayasConnector.fetchPage(ctx(), config, null);
    const jobs = page.records.map((r) => {
      const result = himalayasConnector.normalize(r, config, { companyName: null });
      if (!result.ok) throw new Error(result.reason);
      return NormalizedJobSchema.parse(result.job);
    });

    expect(jobs.map((j) => [j.companyName, classifyLocationFit(j)])).toEqual([
      ["Spreetail Inc.", "remote_india"], // locationRestrictions: India
      ["Invisible Technologies", "remote_india"],
      ["micro1", "remote_india"], // no country restriction; all 37 timezones listed, IST included
      ["Amentum", "mismatch"], // United States only
    ]);

    const [spreetail, invisible] = jobs;
    expect(spreetail).toMatchObject({
      ats: null,
      workplaceType: "remote",
      remoteEligibility: { kind: "countries", countries: ["IN"] },
      // The terms require Apply to use this link unchanged, tracking parameter included.
      applyUrl: "https://himalayas.app/companies/spreetail-inc/jobs/senior-software-engineer-india?utm_source=api",
    });
    expect(spreetail?.expiresAt).toBeInstanceOf(Date);
    expect(invisible).toMatchObject({
      employmentType: "contract",
      compensation: { min: 8, max: 65, currency: "USD", period: "hour" },
    });
  });

  it("treats a job with no restrictions at all as open to anywhere", () => {
    const result = himalayasConnector.normalize(
      {
        externalId: "x",
        payload: {
          guid: "https://himalayas.app/companies/x/jobs/y",
          title: "Backend Engineer",
          companyName: "X",
          applicationLink: "https://himalayas.app/companies/x/jobs/y?utm_source=api",
          locationRestrictions: [],
          timezoneRestrictions: [],
        },
      },
      config,
      { companyName: null },
    );
    expect(result.ok && classifyLocationFit(result.job)).toBe("remote_india");
  });
});

describe("timezoneFit", () => {
  it.each([
    [[5.5], "remote_india"],
    [[1, 2, 5.5, 8], "remote_india"],
    [[4, 7], "unknown"], // near IST: kept
    [[-11, -10, -9.5, -9], "mismatch"],
    [[0, 1], "mismatch"],
  ] as const)("%j -> %s", (offsets, expected) => {
    expect(timezoneFit([...offsets])).toBe(expected);
  });
});
