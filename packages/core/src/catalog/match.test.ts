import { describe, expect, it } from "vitest";
import { DEFAULT_TARGET, LEVEL_TARGETS, matchScore, ROLE_TARGETS, targetFilters } from "./match";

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
        { label: "SDE-1 level", points: 30 },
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

describe("what you're looking for", () => {
  const score = (over: Partial<typeof job>, target: Parameters<typeof matchScore>[2]) =>
    matchScore({ ...job, ...over }, NOW, target).score;

  it("defaults to SDE-1 in any software role: today's behaviour", () => {
    expect(DEFAULT_TARGET).toEqual({ levels: ["sde1"], roles: ["software"] });
    expect(score({}, DEFAULT_TARGET)).toBe(matchScore(job, NOW).score);
  });

  it("for SDE-2, puts SDE-2-level jobs first", () => {
    const sde2 = { levels: ["sde2"], roles: ["software"] } as const;
    expect(score({ levelFit: "stretch" }, sde2)).toBeGreaterThan(score({ levelFit: "fits" }, sde2));
    expect(score({ levelFit: "fits" }, sde2)).toBeGreaterThan(score({ levelFit: "intern" }, sde2));
  });

  it("for mobile, puts mobile roles first and keeps generic software roles in play", () => {
    const mobile = { levels: ["sde1"], roles: ["mobile"] } as const;
    expect(score({ roleFamily: "mobile" }, mobile)).toBeGreaterThan(score({ roleFamily: "general" }, mobile));
    expect(score({ roleFamily: "general" }, mobile)).toBeGreaterThan(score({ roleFamily: "security" }, mobile));
  });

  it("filters by default to what the target scores", () => {
    expect(targetFilters(DEFAULT_TARGET)).toEqual({
      levels: ["fits", "stretch", "unstated"],
      roles: ["general", "backend", "frontend", "fullstack", "data_ml", "unclear"],
    });
    expect(targetFilters({ levels: ["sde2"], roles: ["devops"] }).roles).toEqual([
      "general",
      "backend",
      "unclear",
      "devops",
      "systems",
    ]);
  });

  it("with several choices, gives each job the best of them and filters for all of them", () => {
    const both = { levels: ["sde1", "sde2"], roles: ["backend", "mobile"] } as const;
    expect(score({ levelFit: "fits" }, both)).toBe(score({ levelFit: "stretch" }, both)); // both levels score 30
    expect(score({ roleFamily: "mobile" }, both)).toBe(score({ roleFamily: "backend" }, both));
    expect(targetFilters(both).roles).toEqual(["general", "backend", "frontend", "fullstack", "unclear", "mobile"]);
  });

  it("offers every level and role target with a label", () => {
    expect(Object.keys(LEVEL_TARGETS)).toEqual(["sde1", "sde2", "senior"]);
    expect(Object.values(ROLE_TARGETS).every((t) => t.label.length > 0)).toBe(true);
  });
});
