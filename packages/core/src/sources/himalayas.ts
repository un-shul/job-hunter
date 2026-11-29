import { z } from "zod";
import type { Compensation, EmploymentType, NormalizedLocation, RemoteEligibility } from "../catalog/job";
import { countryCodeOf } from "../catalog/location";
import type { JobSourceConnector } from "./connector";

/**
 * Himalayas remote-jobs API (https://himalayas.app/api). Terms (https://himalayas.app/terms#api) allow a
 * single-user "Personal Agent". They require:
 * - a visible credit with a link (attribution);
 * - Apply must use the API's `applicationLink`, unchanged (applyVia: "source_link");
 * - expired jobs must be removed (purgeOnExpiry);
 * - no redistribution.
 *
 * Their robots.txt disallows `/jobs*&page=`, which also matches the search API's paging, so we read
 * page 1 only: the 20 newest matches per query. At about 21 new India-eligible "software engineer"
 * jobs a day and polls every 4 hours, page 1 covers new jobs with room to spare.
 */

export const HimalayasConfigSchema = z.object({
  query: z.string().min(1),
  /** ISO-2. country=IN returns jobs open to India, including ones with no country restriction. */
  country: z.string().regex(/^[A-Z]{2}$/),
});
export type HimalayasConfig = z.infer<typeof HimalayasConfigSchema>;

const HimalayasJob = z
  .object({
    guid: z.url(),
    title: z.string().min(1),
    companyName: z.string().min(1),
    applicationLink: z.url(),
    description: z.string().nullish(),
    locationRestrictions: z.array(z.string()).nullish(),
    timezoneRestrictions: z.array(z.number()).nullish(),
    employmentType: z.string().nullish(),
    minSalary: z.number().nullish(),
    maxSalary: z.number().nullish(),
    currency: z.string().nullish(),
    salaryPeriod: z.string().nullish(),
    pubDate: z.number().nullish(),
    expiryDate: z.number().nullish(),
  })
  .loose();
type HimalayasJob = z.infer<typeof HimalayasJob>;

export const himalayasConnector: JobSourceConnector<HimalayasConfig> = {
  id: "himalayas",
  kind: "feed",
  configSchema: HimalayasConfigSchema,
  // Page 1 of a search is not the whole board, so absence means nothing. Expiry dates handle removal.
  capabilities: { fullDescription: true, completeSnapshot: false },
  policy: {
    minIntervalMinutes: 60,
    dailyRequestBudget: null,
    attribution: { label: "Himalayas", href: "https://himalayas.app" },
    applyVia: "source_link",
    purgeOnExpiry: true,
    termsUrl: "https://himalayas.app/terms#api",
  },

  async fetchPage(ctx, config) {
    const params = new URLSearchParams({ q: config.query, country: config.country, sort: "recent" });
    const res = await ctx.http.get(`https://himalayas.app/jobs/api/search?${params.toString()}`, {
      signal: ctx.signal,
    });
    const { jobs } = z.object({ jobs: z.array(z.object({ guid: z.string() }).loose()) }).parse(JSON.parse(res.body));
    return { records: jobs.map((j) => ({ externalId: j.guid, payload: j })), next: null };
  },

  normalize(record) {
    const parsed = HimalayasJob.safeParse(record.payload);
    if (!parsed.success) return { ok: false, reason: `Unexpected Himalayas job shape: ${parsed.error.message}` };
    const j = parsed.data;
    const { locations, remoteEligibility } = eligibilityOf(j);

    return {
      ok: true,
      job: {
        externalId: j.guid,
        ats: null, // a feed: identity is the canonical job URL
        companyName: j.companyName.trim(),
        title: j.title.trim(),
        descriptionHtml: j.description?.trim() ? j.description : null,
        locations,
        workplaceType: "remote", // Himalayas lists remote jobs only
        remoteEligibility,
        employmentType: employmentTypeOf(j.employmentType),
        postedAt: j.pubDate ? new Date(j.pubDate * 1000) : null,
        expiresAt: j.expiryDate ? new Date(j.expiryDate * 1000) : null,
        compensation: compensationOf(j),
        applyUrl: j.applicationLink, // unchanged, as the terms require
        isLead: false,
      },
    };
  },
};

/**
 * Country restrictions win. With none, timezone restrictions decide (many listings give every offset,
 * which is effectively worldwide). With neither, anywhere.
 */
function eligibilityOf(j: HimalayasJob): { locations: NormalizedLocation[]; remoteEligibility: RemoteEligibility } {
  const names = j.locationRestrictions ?? [];
  if (names.length > 0) {
    const locations = names.map((raw) => ({ raw, city: null, region: null, countryCode: countryCodeOf(raw) }));
    const codes = locations.map((l) => l.countryCode).filter((c): c is string => c !== null);
    // An unrecognised name stays visible as an unrecognised location, which keeps the fit "unknown".
    return {
      locations,
      remoteEligibility: codes.length ? { kind: "countries", countries: codes } : { kind: "regions", regions: names },
    };
  }
  const offsets = j.timezoneRestrictions ?? [];
  return {
    locations: [],
    remoteEligibility: offsets.length ? { kind: "timezones", offsets } : { kind: "anywhere" },
  };
}

function employmentTypeOf(value: string | null | undefined): EmploymentType | null {
  switch (value?.toLowerCase()) {
    case "full time":
      return "full_time";
    case "part time":
      return "part_time";
    case "contractor":
    case "contract":
      return "contract";
    case "intern":
    case "internship":
      return "internship";
    case "temporary":
      return "temporary";
    default:
      return null; // includes "Other"
  }
}

function compensationOf(j: HimalayasJob): Compensation | null {
  if (!j.maxSalary || !j.currency || !/^[A-Z]{3}$/.test(j.currency)) return null;
  const p = j.salaryPeriod?.toLowerCase() ?? "";
  const period = p.startsWith("hour") ? "hour" : p.startsWith("month") ? "month" : "year";
  return { min: j.minSalary ?? null, max: j.maxSalary, currency: j.currency, period };
}
