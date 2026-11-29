import { z } from "zod";
import { AtsProviderSchema } from "./ats-provider";

/** Shared by the server (validation) and the web UI (typed requests and responses). */

export const CompanySegmentSchema = z.enum(["indian", "mnc_india", "remote_first"]);
export const CompanyPrioritySchema = z.enum(["normal", "high"]);
const RegionSchema = z.enum(["global", "eu"]);

export const AddCompanyRequestSchema = z.object({
  name: z.string().trim().min(1).max(200),
  /** A careers page, a board URL or a single job URL. Detection works from any of them. */
  careersUrl: z.url({ protocol: /^https?$/ }),
  segment: CompanySegmentSchema.optional(),
  priority: CompanyPrioritySchema.optional(),
});
export type AddCompanyRequest = z.infer<typeof AddCompanyRequestSchema>;

export const BoardSummarySchema = z.object({
  provider: AtsProviderSchema,
  boardKey: z.string(),
  region: RegionSchema,
  health: z.enum(["unknown", "ok", "gone", "blocked"]),
  verifiedAt: z.iso.datetime().nullable(),
  /** False means a known blind spot: we know where the jobs are but can't poll them (yet). */
  pollable: z.boolean(),
});

export const CompanySummarySchema = z.object({
  id: z.number().int(),
  name: z.string(),
  careersUrl: z.string().nullable(),
  segment: CompanySegmentSchema.nullable(),
  priority: CompanyPrioritySchema,
  boards: z.array(BoardSummarySchema),
});
export type CompanySummary = z.infer<typeof CompanySummarySchema>;

export const BoardOutcomeSchema = z.enum([
  "verified", // the live public API answered: it's real
  "not_found", // the API says no such board: not saved
  "blocked", // robots.txt or a bot challenge: saved as blocked, never worked around
  "unreachable", // temporary failure: saved unverified, can be retried
  "not_pollable", // recognised, but we can't poll this provider: saved as a blind spot
  "owned_by_other_company", // already registered to a different company: left untouched
]);
export type BoardOutcome = z.infer<typeof BoardOutcomeSchema>;

export const BoardRegistrationSchema = z.object({
  provider: AtsProviderSchema,
  boardKey: z.string(),
  region: RegionSchema,
  outcome: BoardOutcomeSchema,
  jobCount: z.number().int().nonnegative().nullable(),
  evidence: z.string(),
  message: z.string().nullable(),
});
export type BoardRegistration = z.infer<typeof BoardRegistrationSchema>;

export const AddCompanyResponseSchema = z.object({
  company: CompanySummarySchema,
  boards: z.array(BoardRegistrationSchema),
  /** Why the careers page couldn't be read, if it couldn't (for example "blocked by robots.txt"). */
  pageError: z.string().nullable(),
  /** Advice when the page was read but no board was found (for example jobs loaded with JavaScript). */
  hint: z.string().nullable(),
});
export type AddCompanyResponse = z.infer<typeof AddCompanyResponseSchema>;

export const CompanyListSchema = z.object({ companies: z.array(CompanySummarySchema) });

/**
 * The seed file (apps/server/seed/companies.json). Every entry goes through the same detect-and-verify
 * path as POST /api/companies, so a wrong board key is reported and never saved.
 */
export const SeedCompanySchema = z.object({
  name: z.string().trim().min(1),
  segment: CompanySegmentSchema,
  /** The ATS board URL for pollable providers, otherwise the careers or ATS page (a known blind spot). */
  boardUrl: z.url({ protocol: /^https?$/ }),
  priority: CompanyPrioritySchema.optional(),
  /** Where the board was found and why it's this company's. Kept for the next person to check. */
  evidence: z.string().optional(),
});
export type SeedCompany = z.infer<typeof SeedCompanySchema>;

export const SeedFileSchema = z.object({
  version: z.literal(1),
  companies: z.array(SeedCompanySchema),
});

export interface SeedImportResult {
  name: string;
  boards: Array<{ provider: string; boardKey: string; outcome: BoardOutcome; jobCount: number | null }>;
  note: string | null;
}
