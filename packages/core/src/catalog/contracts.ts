import { z } from "zod";
import { AGES } from "./freshness";
import { CompensationSchema, NormalizedLocationSchema, RemoteEligibilitySchema } from "./job";
import { LEVEL_FITS } from "./level";
import { LEVEL_TARGETS, ROLE_TARGETS, type LevelTarget, type RoleTarget } from "./match";
import { ROLE_FAMILIES, TARGET_ROLE_FAMILIES } from "./roles";

/** API contracts for jobs, visits and sources. Shared by the server (validation) and the UI. */

export const LocationFitSchema = z.enum(["india", "remote_india", "unknown", "mismatch"]);
export const LevelFitSchema = z.enum(LEVEL_FITS);
export const RoleFamilySchema = z.enum(ROLE_FAMILIES);
/** "current": posted within 30 days. "archived": 30–60 days. Older jobs are deleted (ADR 0011). */
export const AgeSchema = z.enum(AGES);
/** "match": best match score first (core/catalog/match.ts), also using text relevance when searching. "posted": newest posted. "seen": newest to us. */
export const JobSortSchema = z.enum(["posted", "seen", "match"]);

/** Recall first (ADR 0004): by default, show everything except certain mismatches. */
export const DEFAULT_FITS = ["india", "remote_india", "unknown"] as const;
/** SDE-1 and SDE-2-stretch roles, plus every job that doesn't state a level. Senior and intern are one click away. */
export const DEFAULT_LEVELS = ["fits", "stretch", "unstated"] as const;
/** Your target roles (ADR 0010). Everything else is one click away. */
export const DEFAULT_ROLES = TARGET_ROLE_FAMILIES;
export const DEFAULT_AGES = ["current"] as const;

/** Your mark on a job. Unmarked jobs are "to review". */
export const JobMarkSchema = z.enum(["applied", "hidden"]);
export type JobMark = z.infer<typeof JobMarkSchema>;
/** The Status filter: "none" is to review (unmarked). Applied and hidden jobs are one click away. */
export const JobStatusSchema = z.enum(["none", "applied", "hidden"]);
export const DEFAULT_STATUSES = ["none"] as const;

/** "india,unknown" -> ["india", "unknown"], as query strings carry it. */
const splitCsv = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
const FitListSchema = z.string().transform(splitCsv).pipe(z.array(LocationFitSchema).min(1));
const LevelListSchema = z.string().transform(splitCsv).pipe(z.array(LevelFitSchema).min(1));
const RoleListSchema = z.string().transform(splitCsv).pipe(z.array(RoleFamilySchema).min(1));
const AgeListSchema = z.string().transform(splitCsv).pipe(z.array(AgeSchema).min(1));
const StatusListSchema = z.string().transform(splitCsv).pipe(z.array(JobStatusSchema).min(1));

export const JobListQuerySchema = z.object({
  fit: FitListSchema.default([...DEFAULT_FITS]),
  level: LevelListSchema.default([...DEFAULT_LEVELS]),
  role: RoleListSchema.default([...DEFAULT_ROLES]),
  age: AgeListSchema.default([...DEFAULT_AGES]),
  status: StatusListSchema.default([...DEFAULT_STATUSES]),
  sort: JobSortSchema.default("match"),
  /** What you're looking for: it sets the "Best match" points (core/catalog/match.ts). */
  levelTargets: z
    .string()
    .transform(splitCsv)
    .pipe(z.array(z.enum(Object.keys(LEVEL_TARGETS) as [LevelTarget, ...LevelTarget[]])).min(1))
    .default(["sde1"]),
  roleTargets: z
    .string()
    .transform(splitCsv)
    .pipe(z.array(z.enum(Object.keys(ROLE_TARGETS) as [RoleTarget, ...RoleTarget[]])).min(1))
    .default(["software"]),
  q: z.string().trim().max(200).optional(),
  companyId: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
export type JobListQuery = z.infer<typeof JobListQuerySchema>;

export const JobSourceRefSchema = z.object({
  label: z.string(),
  connector: z.string(),
  attribution: z.object({ label: z.string(), href: z.string() }).nullable(),
});

export const JobSummarySchema = z.object({
  id: z.number().int(),
  title: z.string(),
  companyName: z.string(),
  companyId: z.number().int().nullable(),
  locationLabel: z.string(),
  locationFit: LocationFitSchema,
  levelFit: LevelFitSchema,
  /** Why the level was chosen, shown as is: 'Title says "SDE II"', 'Asks for "5+ years"'. */
  levelReason: z.string(),
  roleFamily: RoleFamilySchema,
  workplaceType: z.enum(["onsite", "hybrid", "remote"]).nullable(),
  firstSeenAt: z.iso.datetime(),
  /** When the source says the job was posted. Null when it doesn't say. */
  postedAt: z.iso.datetime().nullable(),
  /** Posted 30–60 days ago (ADR 0011). */
  archived: z.boolean(),
  /** Applied or hidden by you; null when not marked. */
  mark: JobMarkSchema.nullable(),
  /** "Best match" score, 0–100, with the parts it adds up from. */
  match: z.object({
    score: z.number().int(),
    parts: z.array(z.object({ label: z.string(), points: z.number().int() })),
  }),
  applyUrl: z.string(),
  sources: z.array(JobSourceRefSchema),
});
export type JobSummary = z.infer<typeof JobSummarySchema>;

export const JobListResponseSchema = z.object({
  jobs: z.array(JobSummarySchema),
  /** Matching jobs for the current filters, before pagination. */
  total: z.number().int(),
  /**
   * Counts per value of each filter, with every *other* filter applied, so whatever a filter hides is a
   * visible count, never silent (ADR 0004).
   */
  fitCounts: z.record(LocationFitSchema, z.number().int()),
  levelCounts: z.record(LevelFitSchema, z.number().int()),
  roleCounts: z.record(RoleFamilySchema, z.number().int()),
  ageCounts: z.record(AgeSchema, z.number().int()),
  statusCounts: z.record(JobStatusSchema, z.number().int()),
});
export type JobListResponse = z.infer<typeof JobListResponseSchema>;

export const JobDetailSchema = JobSummarySchema.extend({
  status: z.enum(["open", "closed"]),
  descriptionHtml: z.string().nullable(),
  locations: z.array(NormalizedLocationSchema),
  remoteEligibility: RemoteEligibilitySchema.nullable(),
  employmentType: z.string().nullable(),
  compensation: CompensationSchema.nullable(),
  lastSeenAt: z.iso.datetime(),
  closedAt: z.iso.datetime().nullable(),
  listings: z.array(
    JobSourceRefSchema.extend({
      sourceUrl: z.string().nullable(),
      applyVia: z.enum(["employer", "source_link"]),
      firstSeenAt: z.iso.datetime(),
      lastSeenAt: z.iso.datetime(),
      removedAt: z.iso.datetime().nullable(),
    }),
  ),
});
export type JobDetail = z.infer<typeof JobDetailSchema>;

/** GET /api/freshness: how fresh the list is, for the "Last checked" line. */
export const FreshnessSchema = z.object({
  /** The most recent successful check of any source. Null before the first. */
  lastCheckedAt: z.iso.datetime().nullable(),
  /** Sources due or being checked right now. */
  checking: z.number().int(),
  /** Sources whose last check failed or was blocked (details on the Sources page). */
  failing: z.number().int(),
});
export type Freshness = z.infer<typeof FreshnessSchema>;
/** POST /api/refresh ("Check now"): how many sources were made due. */
export const RefreshResponseSchema = z.object({ queued: z.number().int() });

/** POST /api/jobs/:id/mark. null clears the mark. */
export const MarkRequestSchema = z.object({ mark: JobMarkSchema.nullable() });
export const MarkResponseSchema = z.object({ id: z.number().int(), mark: JobMarkSchema.nullable() });

export const VisitResponseSchema = z.object({
  /** Start of "New since your last visit". Null on the very first visit. */
  since: z.iso.datetime().nullable(),
});

export const SourceStatusSchema = z.object({
  id: z.number().int(),
  label: z.string(),
  connector: z.string(),
  health: z.enum(["unknown", "ok", "failing", "blocked"]),
  enabled: z.boolean(),
  intervalMinutes: z.number().int(),
  lastOkAt: z.iso.datetime().nullable(),
  lastRunAt: z.iso.datetime().nullable(),
  nextRunAt: z.iso.datetime(),
  lastError: z.string().nullable(),
  consecutiveFailures: z.number().int(),
  /** True when the last success is older than a day (or there's never been one). */
  stale: z.boolean(),
  openJobs: z.number().int(),
});

export const BlindSpotSchema = z.object({
  companyId: z.number().int(),
  companyName: z.string(),
  provider: z.string().nullable(),
  reason: z.string(),
});

export const SourcesResponseSchema = z.object({
  sources: z.array(SourceStatusSchema),
  blindSpots: z.array(BlindSpotSchema),
});
export type SourcesResponse = z.infer<typeof SourcesResponseSchema>;
