import { z } from "zod";
import { AtsProviderSchema } from "../registry/ats-provider";

export const CountryCodeSchema = z.string().regex(/^[A-Z]{2}$/, "expected an upper-case ISO 3166-1 alpha-2 code");

export const NormalizedLocationSchema = z.object({
  /** The source's own text, always kept so a parsing mistake can be seen and fixed. */
  raw: z.string(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  countryCode: CountryCodeSchema.nullable(),
});
export type NormalizedLocation = z.infer<typeof NormalizedLocationSchema>;

export const WorkplaceTypeSchema = z.enum(["onsite", "hybrid", "remote"]);
export type WorkplaceType = z.infer<typeof WorkplaceTypeSchema>;
export const EmploymentTypeSchema = z.enum(["full_time", "part_time", "contract", "internship", "temporary"]);
export type EmploymentType = z.infer<typeof EmploymentTypeSchema>;

/**
 * Where a remote job may be done from, when the source says so.
 * `null` on the job means unknown. Unknown is never treated as "anywhere" or as "nowhere" (ADR 0004).
 */
export const RemoteEligibilitySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("anywhere") }),
  z.object({ kind: z.literal("countries"), countries: z.array(CountryCodeSchema).min(1) }),
  /** Free-text regions such as "APAC" or "EMEA", interpreted later by the location rules. */
  z.object({ kind: z.literal("regions"), regions: z.array(z.string().min(1)).min(1) }),
  /** Allowed UTC offsets in hours, e.g. [5.5] for IST (Himalayas' timezoneRestrictions). */
  z.object({ kind: z.literal("timezones"), offsets: z.array(z.number().min(-12).max(14)).min(1) }),
]);
export type RemoteEligibility = z.infer<typeof RemoteEligibilitySchema>;

export const CompensationSchema = z.object({
  min: z.number().nonnegative().nullable(),
  max: z.number().nonnegative().nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  period: z.enum(["year", "month", "hour"]),
});
export type Compensation = z.infer<typeof CompensationSchema>;

export const AtsJobRefSchema = z.object({
  provider: AtsProviderSchema,
  boardKey: z.string().min(1),
  jobId: z.string().min(1),
});
export type AtsJobRef = z.infer<typeof AtsJobRefSchema>;

/**
 * What every connector's `normalize` produces. It's validated at ingestion,
 * so a buggy normalizer fails loudly instead of storing junk.
 */
export const NormalizedJobSchema = z.object({
  /** The source's own stable id for this job. */
  externalId: z.string().min(1),
  /** Present when we know the employer's ATS job: the strongest identity for deduplication. */
  ats: AtsJobRefSchema.nullable(),
  companyName: z.string().min(1),
  title: z.string().min(1),
  /** As delivered by the source. The server sanitizes it before storing (ADR 0007). Null for snippet-only leads. */
  descriptionHtml: z.string().nullable(),
  locations: z.array(NormalizedLocationSchema),
  workplaceType: WorkplaceTypeSchema.nullable(),
  remoteEligibility: RemoteEligibilitySchema.nullable(),
  employmentType: EmploymentTypeSchema.nullable(),
  /** The vendor's posting date, shown as secondary information. "New" uses our own first-seen time. */
  postedAt: z.date().nullable(),
  /** When the source says the listing ends. Sources with purgeOnExpiry require removal after this. */
  expiresAt: z.date().nullable(),
  compensation: CompensationSchema.nullable(),
  applyUrl: z.url(),
  /** True for snippet-only sources: a pointer to a job, not the job itself. */
  isLead: z.boolean(),
});
export type NormalizedJob = z.infer<typeof NormalizedJobSchema>;
