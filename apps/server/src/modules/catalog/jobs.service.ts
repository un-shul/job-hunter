import {
  ageCutoffs,
  AtsProviderSchema,
  blindSpotReason,
  DEFAULT_TARGET,
  describeLocations,
  isArchived,
  matchScore,
  NormalizedLocationSchema,
  postedOn,
  RemoteEligibilitySchema,
  type JobDetail,
  type JobListQuery,
  type JobListResponse,
  type JobMark,
  type JobSummary,
  type MatchTarget,
  type SourcesResponse,
} from "@jobhunter/core";
import { z } from "zod";
import type { JobsRepository, SourceRef } from "./jobs.repository";

export interface JobsServiceDeps {
  repository: JobsRepository;
  now: () => Date;
}

/** A gap shorter than this is the same visit (a refresh, a second tab), so "new" doesn't reset. */
const VISIT_GAP_MS = 30 * 60_000;
const STALE_AFTER_MS = 24 * 3_600_000;
const VISITS_KEY = "visits";
const Visits = z.object({ current: z.iso.datetime(), previous: z.iso.datetime().nullable() });

const LocationsJson = z.array(NormalizedLocationSchema);
const EligibilityJson = RemoteEligibilitySchema.nullable();

/** Browsing the catalog: lists, detail, "new since your last visit", and source health. */
export function createJobsService({ repository, now }: JobsServiceDeps) {
  const iso = (d: Date | null) => (d ? d.toISOString() : null);

  function summary(
    row: {
      id: number;
      title: string;
      company_name: string;
      company_id: number | null;
      locations: unknown;
      workplace_type: JobSummary["workplaceType"];
      remote_eligibility: unknown;
      location_fit: JobSummary["locationFit"];
      level_fit: JobSummary["levelFit"];
      level_reason: string;
      role_family: JobSummary["roleFamily"];
      first_seen_at: Date;
      posted_at: Date | null;
      apply_url: string;
      sources: SourceRef[];
      mark: JobMark | null;
    },
    target: MatchTarget = DEFAULT_TARGET,
  ): JobSummary {
    return {
      id: row.id,
      title: row.title,
      companyName: row.company_name,
      companyId: row.company_id,
      locationLabel: describeLocations(
        LocationsJson.parse(row.locations),
        row.workplace_type,
        EligibilityJson.parse(row.remote_eligibility),
      ),
      locationFit: row.location_fit,
      levelFit: row.level_fit,
      levelReason: row.level_reason,
      roleFamily: row.role_family,
      workplaceType: row.workplace_type,
      firstSeenAt: row.first_seen_at.toISOString(),
      postedAt: iso(row.posted_at),
      archived: isArchived(row.posted_at, row.first_seen_at, now()),
      match: matchScore(
        {
          levelFit: row.level_fit,
          roleFamily: row.role_family,
          locationFit: row.location_fit,
          knownCompany: row.company_id !== null,
          postedOn: postedOn(row.posted_at, row.first_seen_at),
        },
        now(),
        target,
      ),
      applyUrl: row.apply_url,
      sources: row.sources,
      mark: row.mark,
    };
  }

  return {
    /**
     * Called when the UI opens. Returns the start of "New since your last visit": the previous visit,
     * unless this is the same visit (within 30 minutes), in which case the window is kept.
     */
    async recordVisit(): Promise<{ since: string | null }> {
      const at = now();
      const stored = Visits.safeParse(await repository.getUiState(VISITS_KEY));
      let previous: string | null = null;
      if (stored.success) {
        const sameVisit = at.getTime() - Date.parse(stored.data.current) < VISIT_GAP_MS;
        previous = sameVisit ? stored.data.previous : stored.data.current;
      }
      await repository.setUiState(VISITS_KEY, { current: at.toISOString(), previous }, at);
      return { since: previous };
    },

    async listJobs(query: JobListQuery): Promise<JobListResponse> {
      const at = now();
      const { rows, ...counts } = await repository.listJobs(query, ageCutoffs(at).archiveBefore, at);
      const target = { levels: query.levelTargets, roles: query.roleTargets };
      return { jobs: rows.map((row) => summary(row, target)), ...counts };
    },

    /** Applied or hidden, or null to clear. Null result: no such job. */
    async setMark(id: number, mark: JobMark | null): Promise<{ id: number; mark: JobMark | null } | null> {
      return (await repository.setMark(id, mark, now())) ? { id, mark } : null;
    },

    async getJob(id: number): Promise<JobDetail | null> {
      const found = await repository.getJob(id);
      if (!found) return null;
      const p = found.posting;
      return {
        ...summary(p),
        status: p.status,
        descriptionHtml: p.description_html, // sanitized at ingest (ADR 0007)
        locations: LocationsJson.parse(p.locations),
        remoteEligibility: EligibilityJson.parse(p.remote_eligibility),
        employmentType: p.employment_type,
        compensation: p.compensation as JobDetail["compensation"],
        lastSeenAt: p.last_seen_at.toISOString(),
        closedAt: iso(p.closed_at),
        listings: found.listings.map((l) => ({
          label: l.label,
          connector: l.connector_id,
          attribution: l.attribution as SourceRef["attribution"],
          sourceUrl: l.source_url,
          applyVia: l.apply_via,
          firstSeenAt: l.first_seen_at.toISOString(),
          lastSeenAt: l.last_seen_at.toISOString(),
          removedAt: iso(l.removed_at),
        })),
      };
    },

    async sources(): Promise<SourcesResponse> {
      const at = now().getTime();
      const [targets, gaps] = await Promise.all([repository.sourceStatuses(), repository.blindSpots()]);
      return {
        sources: targets.map((t) => ({
          id: t.id,
          label: t.label,
          connector: t.connector_id,
          health: t.health,
          enabled: t.enabled,
          intervalMinutes: t.interval_minutes,
          lastOkAt: iso(t.last_ok_at),
          lastRunAt: iso(t.last_run_at),
          nextRunAt: t.next_run_at.toISOString(),
          lastError: t.last_error,
          consecutiveFailures: t.consecutive_failures,
          stale: !t.last_ok_at || at - t.last_ok_at.getTime() > STALE_AFTER_MS,
          openJobs: Number(t.open_jobs),
        })),
        blindSpots: gaps.map((g) => {
          const provider = g.provider ? AtsProviderSchema.safeParse(g.provider) : null;
          return {
            companyId: g.company_id,
            companyName: g.company_name,
            provider: g.provider,
            reason: blindSpotReason(provider?.success ? provider.data : null),
          };
        }),
      };
    },
  };
}

export type JobsService = ReturnType<typeof createJobsService>;
