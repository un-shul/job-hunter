import { describe, expect, it } from "vitest";
import { NormalizedJobSchema } from "../catalog/job";
import { classifyLocationFit } from "../catalog/location";
import { createAdzunaConnector } from "./adzuna";
import type { FetchContext } from "./connector";
import fixture from "./fixtures/adzuna-search.json";
import type { HttpPort } from "./http";

/** Shape per Adzuna's official OpenAPI spec (developer.adzuna.com/swagger/spec), 2026-12-30. */
const connector = createAdzunaConnector({ appId: "test-id", appKey: "test-key" });
const config = { query: "software engineer", maxDaysOld: 2, maxPages: 3 };

function ctx(requested: string[] = [], body: unknown = fixture): FetchContext {
  const http: HttpPort = {
    get(url) {
      requested.push(url);
      return Promise.resolve({ status: 200, url, headers: {}, body: JSON.stringify(body) });
    },
  };
  return { http, signal: new AbortController().signal, now: () => new Date("2026-12-30T10:00:00Z") };
}

const normalized = async () => {
  const page = await connector.fetchPage(ctx(), config, null);
  return page.records.map((r) => {
    const result = connector.normalize(r, config, { companyName: null });
    if (!result.ok) throw new Error(result.reason);
    return NormalizedJobSchema.parse(result.job);
  });
};

describe("adzuna connector", () => {
  it("searches India for the newest jobs, with the key in the query string", async () => {
    const requested: string[] = [];
    await connector.fetchPage(ctx(requested), config, null);
    const url = new URL(requested[0]!);
    expect(url.origin + url.pathname).toBe("https://api.adzuna.com/v1/api/jobs/in/search/1");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      app_id: "test-id",
      app_key: "test-key",
      what: "software engineer",
      max_days_old: "2",
      sort_by: "date",
      results_per_page: "50",
      "content-type": "application/json",
    });
  });

  it("pages while pages are full, up to maxPages", async () => {
    const full = { results: Array.from({ length: 50 }, (_, i) => ({ ...fixture.results[0], id: String(i) })) };
    expect((await connector.fetchPage(ctx([], full), config, null)).next).toBe(2);
    expect((await connector.fetchPage(ctx([], full), config, 3)).next).toBeNull(); // maxPages reached
    expect((await connector.fetchPage(ctx(), config, null)).next).toBeNull(); // a short page is the last
  });

  it("never stores the credentials, and drops per-search parameters so a job keeps one identity", async () => {
    const page = await connector.fetchPage(ctx(), config, null);
    expect(JSON.stringify(page.records)).not.toMatch(/test-key|test-id/);
    expect(page.records.map((r) => (r.payload as { redirect_url: string }).redirect_url)).toEqual([
      "https://www.adzuna.in/jobs/land/ad/5012345678?utm_medium=api&utm_source=test-app",
      "https://www.adzuna.in/jobs/land/ad/5012345679?utm_medium=api&utm_source=test-app",
      "https://www.adzuna.in/jobs/land/ad/5012345680?utm_medium=api&utm_source=test-app",
    ]);
  });

  it("normalizes results into leads that apply through Adzuna", async () => {
    const [sde, remote, fullStack] = await normalized();
    expect(sde).toMatchObject({
      externalId: "5012345678",
      ats: null,
      companyName: "Example Fintech Pvt Ltd",
      title: "Software Engineer I - Backend", // highlight tags stripped
      employmentType: "full_time",
      postedAt: new Date("2026-12-29T06:30:00Z"),
      compensation: { min: 1200000, max: 1800000, currency: "INR", period: "year" },
      applyUrl: "https://www.adzuna.in/jobs/land/ad/5012345678?utm_medium=api&utm_source=test-app",
      isLead: true,
    });
    expect(sde?.descriptionHtml).toBe(
      "<p>We are hiring a backend software engineer with 0-2 years of experience in Java &amp; Spring…</p>",
    );
    expect(remote).toMatchObject({ employmentType: "contract", compensation: null }); // a predicted salary isn't a salary
    expect(fullStack?.companyName).toBe("Company not stated");
  });

  it("places every job in India, and remote ones as open to India", async () => {
    const jobs = await normalized();
    expect(jobs.map((j) => classifyLocationFit(j))).toEqual(["india", "remote_india", "india"]);
    expect(jobs[0]?.locations[0]).toMatchObject({ city: "Bengaluru", countryCode: "IN" });
  });
});
