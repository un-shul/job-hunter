import { z } from "zod";
import { escapeHtml, htmlToText } from "../catalog/html";
import type { Compensation, EmploymentType } from "../catalog/job";
import { parseLocationText, withStructuredHints } from "../catalog/location";
import type { JobSourceConnector } from "./connector";

/**
 * Adzuna job search API, India (https://developer.adzuna.com/docs/search). Its API terms list "Personal job
 * search" as a permitted use (https://developer.adzuna.com/docs/terms_of_service). They require:
 * - attribution: an "Adzuna" credit with a link;
 * - links to the job go through Adzuna's `redirect_url` (applyVia: "source_link").
 *
 * The API host's robots.txt disallows every bot. We call it under the keyed-API exception (ADR 0012): Adzuna
 * issues the key and its terms permit this use. Results carry a snippet, not the full description, so every
 * job is a lead.
 *
 * Paging: newest first, 50 a page, while pages are full, up to `maxPages`, within `maxDaysOld` days.
 */
export const AdzunaConfigSchema = z.object({
  query: z.string().min(1),
  maxDaysOld: z.number().int().min(1).max(30),
  maxPages: z.number().int().min(1).max(5),
});
export type AdzunaConfig = z.infer<typeof AdzunaConfigSchema>;

export interface AdzunaCredentials {
  appId: string;
  appKey: string;
}

const RESULTS_PER_PAGE = 50;

/** Per-search parameters on `redirect_url`: kept, they would give one job a new identity on every poll. */
const PER_SEARCH_PARAMS = ["se", "v"];

const Id = z.union([z.string().min(1), z.number()]).transform(String);

const SearchResponse = z.object({
  results: z.array(z.object({ id: Id, redirect_url: z.url() }).loose()),
});

const AdzunaJob = z
  .object({
    id: Id,
    title: z.string().min(1),
    description: z.string().nullish(),
    created: z.string().nullish(),
    redirect_url: z.url(),
    company: z.object({ display_name: z.string().nullish() }).loose().nullish(),
    location: z
      .object({ display_name: z.string().nullish(), area: z.array(z.string()).nullish() })
      .loose()
      .nullish(),
    salary_min: z.number().nullish(),
    salary_max: z.number().nullish(),
    salary_is_predicted: z.union([z.string(), z.number()]).nullish(),
    contract_time: z.string().nullish(),
    contract_type: z.string().nullish(),
  })
  .loose();
type AdzunaJob = z.infer<typeof AdzunaJob>;

const REMOTE = /\b(remote|work from home|wfh)\b/i;

export function createAdzunaConnector(credentials: AdzunaCredentials): JobSourceConnector<AdzunaConfig, number> {
  return {
    id: "adzuna",
    kind: "aggregator",
    configSchema: AdzunaConfigSchema,
    // A search is not a whole board, so absence means nothing. Old jobs leave by age (ADR 0011).
    capabilities: { fullDescription: false, completeSnapshot: false },
    policy: {
      minIntervalMinutes: 120,
      dailyRequestBudget: 200,
      attribution: { label: "Adzuna", href: "https://www.adzuna.in" },
      applyVia: "source_link",
      purgeOnExpiry: false,
      termsUrl: "https://developer.adzuna.com/docs/terms_of_service",
    },

    async fetchPage(ctx, config, cursor) {
      const page = cursor ?? 1;
      const params = new URLSearchParams({
        app_id: credentials.appId,
        app_key: credentials.appKey,
        what: config.query,
        max_days_old: String(config.maxDaysOld),
        sort_by: "date",
        results_per_page: String(RESULTS_PER_PAGE),
        "content-type": "application/json",
      });
      const res = await ctx.http.get(`https://api.adzuna.com/v1/api/jobs/in/search/${page}?${params.toString()}`, {
        signal: ctx.signal,
      });
      // A shape change throws here, failing the run loudly.
      const { results } = SearchResponse.parse(JSON.parse(res.body));
      return {
        records: results.map((job) => ({
          externalId: job.id,
          payload: { ...job, redirect_url: withoutPerSearchParams(job.redirect_url) },
        })),
        next: results.length === RESULTS_PER_PAGE && page < config.maxPages ? page + 1 : null,
      };
    },

    normalize(record) {
      const parsed = AdzunaJob.safeParse(record.payload);
      if (!parsed.success) return { ok: false, reason: `Unexpected Adzuna job shape: ${parsed.error.message}` };
      const j = parsed.data;
      const title = oneLine(htmlToText(j.title)); // Adzuna highlights matched words with <strong>
      const snippet = j.description ? oneLine(htmlToText(j.description)) : "";
      const remote = REMOTE.test(title) || REMOTE.test(snippet);
      // area runs from country to city ("India", "Karnataka", "Bengaluru"): read it city first.
      const where = [...(j.location?.area ?? [])].reverse().join(", ") || (j.location?.display_name ?? "");
      const place = withStructuredHints(parseLocationText(where), {
        countryCode: "IN", // the India endpoint only returns jobs in India
        workplaceType: remote ? "remote" : null,
      });

      return {
        ok: true,
        job: {
          externalId: j.id,
          ats: null, // identity is the canonical redirect link
          companyName: j.company?.display_name?.trim() || "Company not stated",
          title,
          descriptionHtml: snippet ? `<p>${escapeHtml(snippet)}</p>` : null,
          locations: place.locations,
          workplaceType: place.workplaceType,
          remoteEligibility: place.remoteEligibility,
          employmentType: employmentTypeOf(j),
          postedAt: j.created && !Number.isNaN(Date.parse(j.created)) ? new Date(j.created) : null,
          expiresAt: null,
          compensation: compensationOf(j),
          applyUrl: j.redirect_url, // through Adzuna, as its terms require
          isLead: true,
        },
      };
    },
  };
}

function withoutPerSearchParams(href: string): string {
  const url = new URL(href);
  for (const p of PER_SEARCH_PARAMS) url.searchParams.delete(p);
  return url.toString();
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function employmentTypeOf(j: AdzunaJob): EmploymentType | null {
  if (j.contract_type === "contract") return "contract";
  if (j.contract_time === "part_time") return "part_time";
  if (j.contract_time === "full_time" || j.contract_type === "permanent") return "full_time";
  return null;
}

/** Adzuna estimates salaries it isn't given (`salary_is_predicted`). An estimate isn't the employer's offer. */
function compensationOf(j: AdzunaJob): Compensation | null {
  if (String(j.salary_is_predicted ?? "0") === "1" || !j.salary_max) return null;
  return { min: j.salary_min ?? null, max: j.salary_max, currency: "INR", period: "year" };
}
