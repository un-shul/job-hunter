import { describe, expect, it } from "vitest";
import { ageCutoffs, isArchived, isTooOldToStore, postedOn } from "./freshness";

const NOW = new Date("2026-11-30T10:00:00.000Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

describe("job age (archive at 30 days, delete at 60)", () => {
  it("counts age from the source's posting date", () => {
    expect(isArchived(daysAgo(29), daysAgo(1), NOW)).toBe(false);
    expect(isArchived(daysAgo(31), daysAgo(1), NOW)).toBe(true); // first seen yesterday, posted a month ago
  });

  it("falls back to when we first saw a job that has no posting date", () => {
    expect(postedOn(null, daysAgo(3))).toEqual(daysAgo(3));
    expect(isArchived(null, daysAgo(31), NOW)).toBe(true);
  });

  it("never trusts a posting date later than when we first saw the job", () => {
    expect(postedOn(daysAgo(-5), daysAgo(2))).toEqual(daysAgo(2)); // a future date from a source
  });

  it("doesn't store jobs posted more than 60 days ago, so a deleted job can't come back on the next poll", () => {
    expect(isTooOldToStore(daysAgo(61), NOW)).toBe(true);
    expect(isTooOldToStore(daysAgo(59), NOW)).toBe(false);
    // Without a posting date we can't tell its age, so it's stored (and aged from when we first see it)
    expect(isTooOldToStore(null, NOW)).toBe(false);
  });

  it("puts the cutoffs 30 and 60 days back", () => {
    expect(ageCutoffs(NOW)).toEqual({ archiveBefore: daysAgo(30), deleteBefore: daysAgo(60) });
  });
});
