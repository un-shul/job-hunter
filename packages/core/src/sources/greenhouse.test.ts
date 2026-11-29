import { describe, expect, it } from "vitest";
import { NormalizedJobSchema } from "../catalog/job";
import { classifyLocationFit } from "../catalog/location";
import type { FetchContext } from "./connector";
import fixture from "./fixtures/greenhouse-razorpay.json";
import { greenhouseConnector } from "./greenhouse";
import type { HttpPort } from "./http";

/** Real Razorpay jobs from the live API (2026-11-29), with descriptions trimmed. */
const BODY = JSON.stringify(fixture);
const config = { boardKey: "razorpaysoftwareprivatelimited" };

const ctx = (body: string, requested: string[] = []): FetchContext => {
  const http: HttpPort = {
    get(url) {
      requested.push(url);
      return Promise.resolve({ status: 200, url, headers: {}, body });
    },
  };
  return { http, signal: new AbortController().signal, now: () => new Date("2026-11-29T10:00:00Z") };
};

describe("greenhouse connector", () => {
  it("fetches the whole board in one request, with descriptions", async () => {
    const requested: string[] = [];
    const page = await greenhouseConnector.fetchPage(ctx(BODY, requested), config, null);
    expect(requested).toEqual([
      "https://boards-api.greenhouse.io/v1/boards/razorpaysoftwareprivatelimited/jobs?content=true",
    ]);
    expect(page.next).toBeNull();
    expect(page.records.map((r) => r.externalId)).toEqual(["4757678005", "4730552005", "4754975005"]);
  });

  it("fails loudly when the response shape changes, rather than returning an empty board", async () => {
    await expect(greenhouseConnector.fetchPage(ctx(JSON.stringify({ data: [] })), config, null)).rejects.toThrow();
  });

  it("normalizes a real job into the shared shape", async () => {
    const page = await greenhouseConnector.fetchPage(ctx(BODY), config, null);
    const result = greenhouseConnector.normalize(page.records[0]!, config, { companyName: "Razorpay" });
    if (!result.ok) throw new Error(result.reason);

    const job = NormalizedJobSchema.parse(result.job); // must satisfy the ingestion contract
    expect(job).toMatchObject({
      externalId: "4757678005",
      ats: { provider: "greenhouse", boardKey: "razorpaysoftwareprivatelimited", jobId: "4757678005" },
      companyName: "Razorpay", // the registry's name wins over "Razorpay Software Private Limited"
      title: "Associate, Business Operations",
      applyUrl: "https://job-boards.greenhouse.io/razorpaysoftwareprivatelimited/jobs/4757678005",
      isLead: false,
    });
    expect(job.postedAt?.toISOString()).toBe("2026-11-26T06:04:36.000Z");
    expect(job.descriptionHtml).toMatch(/^<div class="content-intro"><p>Razorpay is one of India/);
    expect(classifyLocationFit(job)).toBe("india");
  });

  it("classifies each real location", async () => {
    const page = await greenhouseConnector.fetchPage(ctx(BODY), config, null);
    const fits = page.records.map((r) => {
      const result = greenhouseConnector.normalize(r, config, { companyName: null });
      return result.ok ? classifyLocationFit(result.job) : "error";
    });
    expect(fits).toEqual(["india", "mismatch", "india"]); // Bengaluru, Malaysia, "Bengaluru; Mumbai"
  });

  it("falls back to the payload's company name when the registry has none", async () => {
    const page = await greenhouseConnector.fetchPage(ctx(BODY), config, null);
    const result = greenhouseConnector.normalize(page.records[0]!, config, { companyName: null });
    expect(result.ok && result.job.companyName).toBe("Razorpay Software Private Limited");
  });

  it("reports a malformed record instead of throwing", () => {
    const result = greenhouseConnector.normalize({ externalId: "x", payload: { id: "x" } }, config, {
      companyName: null,
    });
    expect(result.ok).toBe(false);
  });
});
