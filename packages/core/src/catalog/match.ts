import { LEVEL_FITS, type LevelFit } from "./level";
import { ROLE_FAMILIES, type RoleFamily } from "./roles";

/**
 * "Best match": an explainable score from 0 to 100 for what you're looking for (a level and a kind of role).
 * It's a weighted sum of what we know about each job, and every part is shown, so a surprising rank can be
 * traced to its cause. The jobs repository mirrors these points in SQL to sort by them (jobs.test checks
 * they agree). The default target is SDE-1 in any software role.
 */

/** Level points out of 30, by the job's level, for each level you can look for. */
export const LEVEL_TARGETS = {
  sde1: {
    label: "SDE-1 (0–2 years)",
    points: { fits: 30, stretch: 20, unstated: 15, intern: 5, senior: 0 },
    filter: ["fits", "stretch", "unstated"],
  },
  sde2: {
    label: "SDE-2 (2–5 years)",
    points: { stretch: 30, fits: 18, unstated: 15, senior: 12, intern: 0 },
    filter: ["fits", "stretch", "unstated"],
  },
  senior: {
    label: "Senior and above",
    points: { senior: 30, stretch: 18, unstated: 12, fits: 0, intern: 0 },
    filter: ["stretch", "unstated", "senior"],
  },
} as const satisfies Record<string, { label: string; points: Record<LevelFit, number>; filter: readonly LevelFit[] }>;

/**
 * Role points out of 25, by the job's role family. Families not listed score 0 and are hidden by default.
 * Specialised targets give generic software roles only a few points, so the specialty ranks first.
 */
export const ROLE_TARGETS = {
  software: {
    label: "Any software role",
    points: { general: 25, backend: 25, frontend: 25, fullstack: 25, data_ml: 20, unclear: 10 },
  },
  backend: { label: "Backend", points: { backend: 25, general: 20, fullstack: 15, unclear: 10 } },
  frontend: { label: "Frontend", points: { frontend: 25, fullstack: 18, general: 15, unclear: 10 } },
  fullstack: { label: "Full stack", points: { fullstack: 25, backend: 18, frontend: 18, general: 18, unclear: 10 } },
  mobile: { label: "Mobile", points: { mobile: 25, general: 6, frontend: 4, unclear: 4 } },
  devops: {
    label: "DevOps / SRE / platform",
    points: { devops: 25, systems: 10, general: 6, backend: 4, unclear: 4 },
  },
  data_ml: { label: "AI / ML / data", points: { data_ml: 25, general: 8, backend: 6, unclear: 4 } },
  qa: { label: "QA / SDET", points: { qa: 25, general: 6, unclear: 4 } },
  systems: { label: "Systems / Linux / embedded", points: { systems: 25, devops: 8, general: 6, unclear: 4 } },
  security: { label: "Security", points: { security: 25, devops: 8, general: 6, unclear: 4 } },
} as const satisfies Record<string, { label: string; points: Partial<Record<RoleFamily, number>> }>;

export type LevelTarget = keyof typeof LEVEL_TARGETS;
export type RoleTarget = keyof typeof ROLE_TARGETS;
/** What you're looking for: one or more levels, and one or more kinds of role. Neither list is empty. */
export interface MatchTarget {
  levels: readonly LevelTarget[];
  roles: readonly RoleTarget[];
}
export const DEFAULT_TARGET: MatchTarget = { levels: ["sde1"], roles: ["software"] };

export const MATCH_POINTS = {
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

/**
 * A target's points for every level and role family (0 where it has none). With several choices, a job gets
 * the best of them: SDE-1 + SDE-2 scores SDE-1-level and SDE-2-level jobs alike. The repository sorts by these.
 */
export function targetPoints(target: MatchTarget): {
  level: Record<LevelFit, number>;
  role: Record<RoleFamily, number>;
} {
  const best = (values: number[]) => Math.max(0, ...values);
  const level = Object.fromEntries(
    LEVEL_FITS.map((l) => [l, best(target.levels.map((t) => LEVEL_TARGETS[t].points[l]))]),
  ) as Record<LevelFit, number>;
  const role = Object.fromEntries(
    ROLE_FAMILIES.map((f) => [
      f,
      best(target.roles.map((t) => (ROLE_TARGETS[t].points as Partial<Record<RoleFamily, number>>)[f] ?? 0)),
    ]),
  ) as Record<RoleFamily, number>;
  return { level, role };
}

/** The level and role filters to start from for a target: everything any of its choices scores. */
export function targetFilters(target: MatchTarget): { levels: LevelFit[]; roles: RoleFamily[] } {
  const roles = ROLE_FAMILIES.filter((f) => targetPoints(target).role[f] > 0);
  const levels = LEVEL_FITS.filter((l) =>
    target.levels.some((t) => (LEVEL_TARGETS[t].filter as readonly LevelFit[]).includes(l)),
  );
  return { levels, roles };
}

type LocationFit = keyof typeof MATCH_POINTS.location;

const LABELS = {
  level: {
    fits: "SDE-1 level",
    stretch: "SDE-2 level",
    unstated: "Level not stated",
    intern: "Internship",
    senior: "Senior+ level",
  } satisfies Record<LevelFit, string>,
  role: {
    general: "Software engineer",
    backend: "Backend",
    frontend: "Frontend",
    fullstack: "Full stack",
    data_ml: "Data / ML / AI",
    unclear: "Engineer, type unclear",
    mobile: "Mobile",
    devops: "DevOps / SRE",
    qa: "QA / SDET",
    systems: "Systems",
    security: "Security",
    solutions: "Solutions",
    ai_gig: "AI-training gig",
    other: "Other role",
  } satisfies Record<RoleFamily, string>,
  location: { india: "In India", remote_india: "Remote, open to India", unknown: "Location unclear", mismatch: "" },
} as const;

export interface MatchScore {
  score: number;
  parts: { label: string; points: number }[];
}

export function matchScore(
  job: { levelFit: LevelFit; roleFamily: RoleFamily; locationFit: LocationFit; knownCompany: boolean; postedOn: Date },
  now: Date,
  target: MatchTarget = DEFAULT_TARGET,
): MatchScore {
  const points = targetPoints(target);
  const ageDays = (now.getTime() - job.postedOn.getTime()) / 86_400_000;
  const fresh = MATCH_POINTS.freshness.find(([days]) => ageDays <= days);
  const parts = [
    { label: LABELS.level[job.levelFit], points: points.level[job.levelFit] },
    { label: LABELS.role[job.roleFamily], points: points.role[job.roleFamily] },
    { label: LABELS.location[job.locationFit], points: MATCH_POINTS.location[job.locationFit] },
    { label: "Company you track", points: job.knownCompany ? MATCH_POINTS.knownCompany : 0 },
    {
      label: fresh ? `Posted in the last ${fresh[0] === 1 ? "day" : `${fresh[0]} days`}` : "",
      points: fresh ? fresh[1] : 0,
    },
  ].filter((p) => p.points > 0);
  return { score: parts.reduce((sum, p) => sum + p.points, 0), parts };
}
