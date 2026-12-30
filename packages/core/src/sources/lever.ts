import { z } from "zod";
import { escapeHtml } from "../catalog/html";
import type { Compensation, EmploymentType, WorkplaceType } from "../catalog/job";
import { parseLocationText, withStructuredHints } from "../catalog/location";
import type { JobSourceConnector } from "./connector";

/**
 * Lever Postings API (https://github.com/lever/postings-api). Global and EU instances.
 * It's paginated with skip/limit. Lever's robots.txt asks for Crawl-delay: 1, which the HTTP client honours.
 * Published postings form a complete snapshot of the board.
 */

export const LeverConfigSchema = z.object({
  boardKey: z.string().min(1),
  region: z.enum(["global", "eu"]).default("global"),
});
export type LeverConfig = z.infer<typeof LeverConfigSchema>;

const PAGE_SIZE = 100;

const LeverPosting = z
  .object({
    id: z.string().min(1),
    text: z.string().min(1),
    hostedUrl: z.url(),
    categories: z
      .object({
        location: z.string().nullish(),
        allLocations: z.array(z.string()).nullish(),
        commitment: z.string().nullish(),
      })
      .loose(),
    country: z.string().nullish(),
    workplaceType: z.string().nullish(),
    createdAt: z.number().nullish(),
    description: z.string().nullish(),
    lists: z.array(z.object({ text: z.string(), content: z.string() })).nullish(),
    additional: z.string().nullish(),
    salaryRange: z
      .object({ min: z.number().nullish(), max: z.number().nullish(), currency: z.string(), interval: z.string() })
      .nullish(),
  })
  .loose();
type LeverPosting = z.infer<typeof LeverPosting>;

export const leverConnector: JobSourceConnector<LeverConfig, number> = {
  id: "lever",
  kind: "ats_board",
  configSchema: LeverConfigSchema,
  capabilities: { fullDescription: true, completeSnapshot: true },
  policy: {
    // Public, cached board APIs that every careers-page view hits. "Check now" may re-poll after 15 minutes.
    minIntervalMinutes: 15,
    dailyRequestBudget: null,
    attribution: null,
    applyVia: "employer",
    purgeOnExpiry: false,
    termsUrl: "https://github.com/lever/postings-api",
  },

  async fetchPage(ctx, config, cursor) {
    const skip = cursor ?? 0;
    const host = config.region === "eu" ? "api.eu.lever.co" : "api.lever.co";
    const url = `https://${host}/v0/postings/${encodeURIComponent(config.boardKey)}?mode=json&skip=${skip}&limit=${PAGE_SIZE}`;
    const res = await ctx.http.get(url, { signal: ctx.signal });
    const postings = z.array(z.object({ id: z.string() }).loose()).parse(JSON.parse(res.body));
    return {
      records: postings.map((p) => ({ externalId: p.id, payload: p })),
      next: postings.length === PAGE_SIZE ? skip + PAGE_SIZE : null,
    };
  },

  normalize(record, config, context) {
    const parsed = LeverPosting.safeParse(record.payload);
    if (!parsed.success) return { ok: false, reason: `Unexpected Lever posting shape: ${parsed.error.message}` };
    const p = parsed.data;

    const places = p.categories.allLocations?.length ? p.categories.allLocations : [p.categories.location ?? ""];
    const where = withStructuredHints(parseLocationText(places.join("; ")), {
      countryCode: p.country ?? null,
      workplaceType: workplaceTypeOf(p.workplaceType),
    });

    return {
      ok: true,
      job: {
        externalId: p.id,
        ats: { provider: "lever", boardKey: config.boardKey, jobId: p.id },
        companyName: context.companyName ?? config.boardKey,
        title: p.text.trim(),
        descriptionHtml: descriptionOf(p),
        locations: where.locations,
        workplaceType: where.workplaceType,
        remoteEligibility: where.remoteEligibility,
        employmentType: employmentTypeOf(p.categories.commitment),
        postedAt: p.createdAt ? new Date(p.createdAt) : null,
        expiresAt: null, // ATS boards don't publish an end date; closure works by absence
        compensation: compensationOf(p.salaryRange),
        applyUrl: p.hostedUrl,
        isLead: false,
      },
    };
  },
};

/** Lever splits a description into an intro, headed lists and an "additional" section. */
function descriptionOf(p: LeverPosting): string | null {
  const parts = [
    p.description,
    ...(p.lists ?? []).map((l) => `<h3>${escapeHtml(l.text)}</h3><ul>${l.content}</ul>`),
    p.additional,
  ].filter((s): s is string => !!s && s.trim() !== "");
  return parts.length ? parts.join("\n") : null;
}

function workplaceTypeOf(value: string | null | undefined): WorkplaceType | null {
  switch (value) {
    case "onsite":
      return "onsite";
    case "hybrid":
      return "hybrid";
    case "remote":
      return "remote";
    default:
      return null; // includes Lever's "unspecified"
  }
}

/** Free text per employer: "full time", "Full Time Employee", "On-roll", "Contractual", "Intern", "Consultant". */
export function employmentTypeOf(commitment: string | null | undefined): EmploymentType | null {
  const c = commitment?.toLowerCase() ?? "";
  if (/intern/.test(c)) return "internship";
  if (/contract|consult|freelance/.test(c)) return "contract";
  if (/part[\s-]?time/.test(c)) return "part_time";
  if (/temp/.test(c)) return "temporary";
  if (/full[\s-]?time|on-?roll|permanent|employee/.test(c)) return "full_time";
  return null;
}

function compensationOf(range: LeverPosting["salaryRange"]): Compensation | null {
  // Paytm publishes {min: 0, max: 0}: that means "not given", not zero pay.
  if (!range || !range.max || range.max <= 0 || !/^[A-Z]{3}$/.test(range.currency)) return null;
  const period = range.interval.includes("hour") ? "hour" : range.interval.includes("month") ? "month" : "year";
  return { min: range.min && range.min > 0 ? range.min : null, max: range.max, currency: range.currency, period };
}
