import { describe, expect, it } from "vitest";
import { boardProbeUrl, isPollable, parseBoardProbe } from "./board-probe";

describe("isPollable", () => {
  it("allows only providers we can legitimately poll", () => {
    expect(["greenhouse", "lever", "ashby"].every((p) => isPollable(p as never))).toBe(true);
    // SmartRecruiters' API host disallows us in robots.txt; Workday has no official API (ADR 0005).
    expect(isPollable("smartrecruiters")).toBe(false);
    expect(isPollable("workday")).toBe(false);
  });
});

describe("boardProbeUrl", () => {
  it.each([
    [
      { provider: "greenhouse", boardKey: "stripe", region: "global" },
      "https://boards-api.greenhouse.io/v1/boards/stripe/jobs",
    ],
    [
      { provider: "lever", boardKey: "cred", region: "global" },
      "https://api.lever.co/v0/postings/cred?mode=json&limit=1",
    ],
    [
      { provider: "lever", boardKey: "acme", region: "eu" },
      "https://api.eu.lever.co/v0/postings/acme?mode=json&limit=1",
    ],
    [{ provider: "ashby", boardKey: "atlan", region: "global" }, "https://api.ashbyhq.com/posting-api/job-board/atlan"],
  ] as const)("%o", (board, url) => {
    expect(boardProbeUrl(board)).toBe(url);
  });

  it("encodes board keys", () => {
    expect(boardProbeUrl({ provider: "ashby", boardKey: "a b/c", region: "global" })).toBe(
      "https://api.ashbyhq.com/posting-api/job-board/a%20b%2Fc",
    );
  });
});

describe("parseBoardProbe", () => {
  it("reads Greenhouse's total", () => {
    expect(parseBoardProbe("greenhouse", JSON.stringify({ jobs: [{}, {}], meta: { total: 23 } }))).toEqual({
      jobCount: 23,
    });
  });
  it("counts Ashby's jobs", () => {
    expect(parseBoardProbe("ashby", JSON.stringify({ apiVersion: "1", jobs: [{}, {}, {}] }))).toEqual({ jobCount: 3 });
  });
  it("accepts Lever's array without a count (probed with limit=1)", () => {
    expect(parseBoardProbe("lever", "[]")).toEqual({ jobCount: null });
  });
  it("fails loudly when an API returns an unexpected shape", () => {
    expect(() => parseBoardProbe("greenhouse", JSON.stringify({ data: [] }))).toThrow();
    expect(() => parseBoardProbe("lever", JSON.stringify({ ok: false }))).toThrow();
  });
});
