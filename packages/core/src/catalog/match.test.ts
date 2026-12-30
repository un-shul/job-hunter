import { describe, expect, it } from "vitest";
import { matchScore } from "./match";

const NOW = new Date("2026-12-30T10:00:00.000Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
const job: Parameters<typeof matchScore>[0] = {
  levelFit: "fits",
  roleFamily: "backend",
  locationFit: "india",
  knownCompany: true,
  postedOn: daysAgo(0.5),
};

describe("matchScore", () => {
  it("adds up explainable parts, 100 at best", () => {
    expect(matchScore(job, NOW)).toEqual({
      score: 100,
      parts: [
        { label: "Fits SDE-1", points: 30 },
        { label: "Backend", points: 25 },
        { label: "In India", points: 20 },
        { label: "Company you track", points: 10 },
        { label: "Posted in the last day", points: 15 },
      ],
    });
  });

  it("ranks a fresh SDE-1 job above an older or vaguer one", () => {
    const score = (over: Partial<typeof job>) => matchScore({ ...job, ...over }, NOW).score;
    expect(score({})).toBeGreaterThan(score({ postedOn: daysAgo(10) }));
    expect(score({ levelFit: "stretch" })).toBeGreaterThan(score({ levelFit: "unstated" }));
    expect(score({ locationFit: "remote_india" })).toBeGreaterThan(score({ locationFit: "unknown" }));
    expect(score({ knownCompany: false })).toBe(90);
  });

  it("gives nothing for what doesn't fit, and leaves zero parts out", () => {
    const r = matchScore(
      {
        levelFit: "senior",
        roleFamily: "security",
        locationFit: "mismatch",
        knownCompany: false,
        postedOn: daysAgo(45),
      },
      NOW,
    );
    expect(r).toEqual({ score: 0, parts: [] });
  });
});
