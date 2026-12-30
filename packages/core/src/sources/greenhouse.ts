import { z } from "zod";
import { decodeHtmlEntities } from "../catalog/html";
import { parseLocationText } from "../catalog/location";
import type { JobSourceConnector } from "./connector";

/**
 * Greenhouse Job Board API (https://developers.greenhouse.io/job-board.html).
 * One unauthenticated GET returns every published job for a board (Stripe: 771), with descriptions.
 * The listing is a complete snapshot, so a job missing from it has been taken down.
 */

export const GreenhouseConfigSchema = z.object({ boardKey: z.string().min(1) });
export type GreenhouseConfig = z.infer<typeof GreenhouseConfigSchema>;

const BoardResponse = z.object({ jobs: z.array(z.object({ id: z.number() }).loose()) });

/** Only the fields we use. Everything else is kept in the raw payload. */
const GreenhouseJob = z
  .object({
    id: z.number(),
    title: z.string().min(1),
    absolute_url: z.url(),
    location: z.object({ name: z.string() }).nullish(),
    content: z.string().nullish(),
    company_name: z.string().nullish(),
    first_published: z.string().nullish(),
    updated_at: z.string().nullish(),
  })
  .loose();

export const greenhouseConnector: JobSourceConnector<GreenhouseConfig> = {
  id: "greenhouse",
  kind: "ats_board",
  configSchema: GreenhouseConfigSchema,
  capabilities: { fullDescription: true, completeSnapshot: true },
  policy: {
    // Public, cached board APIs that every careers-page view hits. "Check now" may re-poll after 15 minutes.
    minIntervalMinutes: 15,
    dailyRequestBudget: null,
    attribution: null,
    applyVia: "employer",
    purgeOnExpiry: false,
    termsUrl: "https://developers.greenhouse.io/job-board.html",
  },

  async fetchPage(ctx, config) {
    const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(config.boardKey)}/jobs?content=true`;
    const res = await ctx.http.get(url, { signal: ctx.signal });
    // A shape change throws here, failing the run loudly instead of storing nothing and closing every job.
    const { jobs } = BoardResponse.parse(JSON.parse(res.body));
    return { records: jobs.map((job) => ({ externalId: String(job.id), payload: job })), next: null };
  },

  normalize(record, config, context) {
    const parsed = GreenhouseJob.safeParse(record.payload);
    if (!parsed.success) return { ok: false, reason: `Unexpected Greenhouse job shape: ${parsed.error.message}` };
    const job = parsed.data;
    const where = parseLocationText(job.location?.name ?? "");

    return {
      ok: true,
      job: {
        externalId: String(job.id),
        ats: { provider: "greenhouse", boardKey: config.boardKey, jobId: String(job.id) },
        companyName: context.companyName ?? job.company_name ?? config.boardKey,
        title: job.title.trim(),
        // Greenhouse entity-escapes the HTML. Decode once here; the server sanitizes before storing.
        descriptionHtml: job.content ? decodeHtmlEntities(job.content) : null,
        locations: where.locations,
        workplaceType: where.workplaceType,
        remoteEligibility: where.remoteEligibility,
        employmentType: null,
        postedAt: parseDate(job.first_published ?? job.updated_at),
        expiresAt: null, // ATS boards don't publish an end date; closure works by absence
        compensation: null,
        applyUrl: job.absolute_url,
        isLead: false,
      },
    };
  },
};

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
