import type { LevelFit } from "./level";
import type { RoleFamily } from "./roles";

/**
 * "Best match": an explainable score from 0 to 100 that works without a search. It's a weighted sum of what
 * we know about each job. Each part is shown to you, so a surprising rank can be traced to its cause.
 * The jobs repository mirrors these points in SQL to sort by them: change both together (the tests compare).
 */
export const MATCH_POINTS = {
  level: { fits: 30, stretch: 20, unstated: 15, intern: 5, senior: 0 } satisfies Record<LevelFit, number>,
  role: {
    general: 25,
    backend: 25,
    frontend: 25,
    fullstack: 25,
    data_ml: 20,
    unclear: 10,
    mobile: 0,
    devops: 0,
    qa: 0,
    systems: 0,
    security: 0,
    solutions: 0,
    ai_gig: 0,
    other: 0,
  } satisfies Record<RoleFamily, number>,
  location: { india: 20, remote_india: 18, unknown: 8, mismatch: 0 },
  /** The company is in your registry (the seeded list or one you added), not a stranger from a feed. */
  knownCompany: 10,
  /** Posted within this many days: points. The first match wins. */
  freshness: [
    [1, 15],
    [3, 12],
    [7, 9],
    [14, 6],
    [30, 3],
  ] as const,
} as const;

type LocationFit = keyof typeof MATCH_POINTS.location;

const LABELS = {
  level: {
    fits: "Fits SDE-1",
    stretch: "Stretch (SDE-2)",
    unstated: "Level not stated",
    intern: "Internship",
    senior: "Senior+",
  },
  role: {
    general: "Software engineer",
    backend: "Backend",
    frontend: "Frontend",
    fullstack: "Full stack",
    data_ml: "Data / ML / AI",
    unclear: "Engineer, type unclear",
  } as Partial<Record<RoleFamily, string>>,
  location: { india: "In India", remote_india: "Remote, open to India", unknown: "Location unclear", mismatch: "" },
} as const;

export interface MatchScore {
  score: number;
  parts: { label: string; points: number }[];
}

export function matchScore(
  job: { levelFit: LevelFit; roleFamily: RoleFamily; locationFit: LocationFit; knownCompany: boolean; postedOn: Date },
  now: Date,
): MatchScore {
  const ageDays = (now.getTime() - job.postedOn.getTime()) / 86_400_000;
  const fresh = MATCH_POINTS.freshness.find(([days]) => ageDays <= days);
  const parts = [
    { label: LABELS.level[job.levelFit], points: MATCH_POINTS.level[job.levelFit] },
    { label: LABELS.role[job.roleFamily] ?? "", points: MATCH_POINTS.role[job.roleFamily] },
    { label: LABELS.location[job.locationFit], points: MATCH_POINTS.location[job.locationFit] },
    { label: "Company you track", points: job.knownCompany ? MATCH_POINTS.knownCompany : 0 },
    {
      label: fresh ? `Posted in the last ${fresh[0] === 1 ? "day" : `${fresh[0]} days`}` : "",
      points: fresh ? fresh[1] : 0,
    },
  ].filter((p) => p.points > 0);
  return { score: parts.reduce((sum, p) => sum + p.points, 0), parts };
}
