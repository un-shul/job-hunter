import { z } from "zod";
import type { Compensation, EmploymentType, WorkplaceType } from "../catalog/job";
import { countryCodeOf, parseLocationText, withStructuredHints } from "../catalog/location";
import type { JobSourceConnector } from "./connector";

/**
 * Ashby public Job Postings API (https://developers.ashbyhq.com/docs/public-job-posting-api).
 * One unauthenticated GET returns every listed job, with compensation when requested.
 * Unlisted jobs ("only available via direct link") are respected and skipped.
 */

export const AshbyConfigSchema = z.object({ boardKey: z.string().min(1) });
export type AshbyConfig = z.infer<typeof AshbyConfigSchema>;

const AshbyJob = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    jobUrl: z.url(),
    location: z.string().nullish(),
    secondaryLocations: z.array(z.object({ location: z.string().nullish() }).loose()).nullish(),
    isListed: z.boolean().nullish(),
    isRemote: z.boolean().nullish(),
    workplaceType: z.string().nullish(),
    employmentType: z.string().nullish(),
    descriptionHtml: z.string().nullish(),
    publishedAt: z.string().nullish(),
    address: z
      .object({ postalAddress: z.object({ addressCountry: z.string().nullish() }).loose().nullish() })
      .loose()
      .nullish(),
    compensation: z
      .object({
        summaryComponents: z
          .array(
            z
              .object({
                compensationType: z.string().nullish(),
                interval: z.string().nullish(),
                currencyCode: z.string().nullish(),
                minValue: z.number().nullish(),
                maxValue: z.number().nullish(),
              })
              .loose(),
          )
          .nullish(),
      })
      .loose()
      .nullish(),
  })
  .loose();
type AshbyJob = z.infer<typeof AshbyJob>;

export const ashbyConnector: JobSourceConnector<AshbyConfig> = {
  id: "ashby",
  kind: "ats_board",
  configSchema: AshbyConfigSchema,
  capabilities: { fullDescription: true, completeSnapshot: true },
  policy: {
    // Public, cached board APIs that every careers-page view hits. "Check now" may re-poll after 15 minutes.
    minIntervalMinutes: 15,
    dailyRequestBudget: null,
    attribution: null,
    applyVia: "employer",
    purgeOnExpiry: false,
    termsUrl: "https://developers.ashbyhq.com/docs/public-job-posting-api",
  },

  async fetchPage(ctx, config) {
    const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(config.boardKey)}?includeCompensation=true`;
    const res = await ctx.http.get(url, { signal: ctx.signal });
    const { jobs } = z
      .object({ jobs: z.array(z.object({ id: z.string(), isListed: z.boolean().nullish() }).loose()) })
      .parse(JSON.parse(res.body));
    return {
      records: jobs.filter((j) => j.isListed !== false).map((j) => ({ externalId: j.id, payload: j })),
      next: null,
    };
  },

  normalize(record, config, context) {
    const parsed = AshbyJob.safeParse(record.payload);
    if (!parsed.success) return { ok: false, reason: `Unexpected Ashby job shape: ${parsed.error.message}` };
    const j = parsed.data;

    const places = [j.location, ...(j.secondaryLocations ?? []).map((s) => s.location)].filter((s): s is string => !!s);
    const where = withStructuredHints(parseLocationText(places.join("; ")), {
      countryCode: countryCodeOf(j.address?.postalAddress?.addressCountry),
      workplaceType: j.isRemote ? "remote" : workplaceTypeOf(j.workplaceType),
    });

    return {
      ok: true,
      job: {
        externalId: j.id,
        ats: { provider: "ashby", boardKey: config.boardKey, jobId: j.id },
        companyName: context.companyName ?? config.boardKey,
        title: j.title.trim(),
        descriptionHtml: j.descriptionHtml?.trim() ? j.descriptionHtml : null,
        locations: where.locations,
        workplaceType: where.workplaceType,
        remoteEligibility: where.remoteEligibility,
        employmentType: employmentTypeOf(j.employmentType),
        postedAt: j.publishedAt && !Number.isNaN(Date.parse(j.publishedAt)) ? new Date(j.publishedAt) : null,
        expiresAt: null, // ATS boards don't publish an end date; closure works by absence
        compensation: compensationOf(j),
        applyUrl: j.jobUrl,
        isLead: false,
      },
    };
  },
};

function workplaceTypeOf(value: string | null | undefined): WorkplaceType | null {
  switch (value?.toLowerCase()) {
    case "remote":
      return "remote";
    case "hybrid":
      return "hybrid";
    case "onsite":
    case "on-site":
      return "onsite";
    default:
      return null;
  }
}

function employmentTypeOf(value: string | null | undefined): EmploymentType | null {
  switch (value) {
    case "FullTime":
      return "full_time";
    case "PartTime":
      return "part_time";
    case "Intern":
      return "internship";
    case "Contract":
      return "contract";
    case "Temporary":
      return "temporary";
    default:
      return null;
  }
}

function compensationOf(j: AshbyJob): Compensation | null {
  const salary = j.compensation?.summaryComponents?.find((c) => c.compensationType === "Salary");
  if (!salary?.currencyCode || !/^[A-Z]{3}$/.test(salary.currencyCode) || !salary.maxValue) return null;
  const interval = salary.interval?.toUpperCase() ?? "";
  const period = interval.includes("HOUR") ? "hour" : interval.includes("MONTH") ? "month" : "year";
  return { min: salary.minValue ?? null, max: salary.maxValue, currency: salary.currencyCode, period };
}
