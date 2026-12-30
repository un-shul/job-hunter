import {
  ageCutoffs,
  BlockedError,
  canonicalizeUrl,
  classifyLocationFit,
  HttpStatusError,
  htmlToText,
  isTooOldToStore,
  JOB_TAG_RULES_VERSION,
  nextRunAt,
  NormalizedJobSchema,
  normalizeTitle,
  stableStringify,
  tagJob,
  TransientHttpError,
  type Freshness,
  type HttpPort,
  type JobSourceConnector,
  type RawRecord,
  type RunOutcome,
} from "@jobhunter/core";
import { ZodError } from "zod";
import { sha256Hex } from "../../platform/hash";
import { sanitizeJobHtml } from "../../platform/html/sanitize";
import type { Logger } from "../../platform/logger";
import type { RegistryService } from "../registry/registry.service";
import type { CatalogRepository, PostingInput, TargetRow } from "./catalog.repository";
import { boardTargetConfig, CONNECTORS, FEED_TARGETS, type FeedTarget } from "./connectors";

type CompanyRef = { companyId: number; companyName: string };

export interface CatalogServiceDeps {
  repository: CatalogRepository;
  /** Runs `work` in one database transaction, with a repository bound to it (unit of work). */
  transaction: <T>(work: (repository: CatalogRepository) => Promise<T>) => Promise<T>;
  registry: Pick<RegistryService, "listPollableBoards" | "boardContext" | "recordBoardHealth" | "findCompanyByName">;
  http: HttpPort;
  now: () => Date;
  log: Logger;
  connectors?: Readonly<Record<string, JobSourceConnector<unknown, unknown>>>;
  feedTargets?: readonly FeedTarget[];
}

export interface RunSummary {
  targetId: number;
  status: "succeeded" | "failed" | "blocked";
  pages: number;
  recordsSeen: number;
  recordsChanged: number;
  rejected: number;
  /** Posted more than 60 days ago: not stored (ADR 0011). */
  tooOld: number;
  jobsNew: number;
  jobsClosed: number;
  error: string | null;
}

/** Below this many active listings, an empty response is believable (a small board really emptied). */
const EMPTY_LISTING_GUARD = 3;
/** Hourly: about 1,500 small requests a day across the ATS hosts, each spaced a second or more apart. */
const POLL_INTERVAL_MINUTES = { normal: 60, high: 30 } as const;

/**
 * Discovery: turn verified boards into poll targets, and run one poll end to end:
 * fetch -> raw (stored when changed) -> normalize -> validate -> sanitize -> analyse -> upsert by identity,
 * then closure for complete snapshots.
 */
export function createCatalogService(deps: CatalogServiceDeps) {
  const { repository, transaction, registry, http, now, log } = deps;
  const connectors = deps.connectors ?? CONNECTORS;
  const feedTargets = deps.feedTargets ?? FEED_TARGETS;

  async function ingestRecord(
    target: TargetRow,
    connector: JobSourceConnector<unknown, unknown>,
    config: unknown,
    record: RawRecord,
    payload: { json: string; hash: string },
    /** A board's company, or a lookup by name for feeds that span many companies. */
    company: CompanyRef | ((name: string) => Promise<CompanyRef | null>) | null,
    at: Date,
  ): Promise<"new" | "updated" | "rejected" | "too_old"> {
    const { json: payloadJson, hash: contentHash } = payload;
    const boardCompany = typeof company === "function" ? null : company;

    const normalized = connector.normalize(record, config, { companyName: boardCompany?.companyName ?? null });
    const valid = normalized.ok ? NormalizedJobSchema.safeParse(normalized.job) : null;
    if (!valid?.success) {
      // Keep the raw payload, so the failure can be investigated and re-normalized after a fix.
      await repository.insertRawRecord(target.id, record.externalId, contentHash, payloadJson, at);
      log.warn(
        {
          target: target.label,
          externalId: record.externalId,
          reason: normalized.ok ? valid?.error.message : normalized.reason,
        },
        "record rejected by normalization",
      );
      return "rejected";
    }

    const job = valid.data;
    // Nothing is written, so a job deleted for age doesn't come back while its source keeps listing it.
    if (isTooOldToStore(job.postedAt, at)) return "too_old";
    // Feeds list many companies. Link a job to a registry company when the name matches exactly
    // (by the registry key). Fuzzy matching is Phase 3.
    const resolved = typeof company === "function" ? await company(job.companyName) : company;
    const descriptionHtml = job.descriptionHtml ? sanitizeJobHtml(job.descriptionHtml) : null;
    // Identity, strongest first: the employer's ATS reference, else the canonical URL, else the listing itself.
    const canonicalUrl = job.ats ? null : canonicalizeUrl(job.applyUrl);
    const descriptionText = descriptionHtml ? htmlToText(descriptionHtml) : null;
    const posting: PostingInput = {
      companyId: resolved?.companyId ?? null,
      companyName: resolved?.companyName ?? job.companyName,
      title: job.title,
      normalizedTitle: normalizeTitle(job.title),
      descriptionHtml,
      descriptionText,
      locations: job.locations,
      workplaceType: job.workplaceType,
      remoteEligibility: job.remoteEligibility,
      employmentType: job.employmentType,
      compensation: job.compensation,
      locationFit: classifyLocationFit(job),
      tags: {
        ...tagJob({
          title: job.title,
          companyName: job.companyName,
          descriptionText,
          employmentType: job.employmentType,
        }),
        rulesVersion: JOB_TAG_RULES_VERSION,
      },
      postedAt: job.postedAt,
      expiresAt: job.expiresAt,
      applyUrl: job.applyUrl,
      canonicalUrl,
      ats: job.ats,
      isLead: job.isLead,
      contentHash: sha256Hex(stableStringify(job)),
    };

    // Raw record, posting and listing commit together. A crash can't leave a half-linked record.
    return transaction(async (tx) => {
      const rawId = await tx.insertRawRecord(target.id, record.externalId, contentHash, payloadJson, at);
      const existingId =
        job.ats || canonicalUrl ? null : await tx.findPostingIdForListing(target.id, record.externalId);
      const { id, inserted } = await tx.upsertPosting(posting, at, existingId);
      await tx.upsertListing(
        {
          postingId: id,
          targetId: target.id,
          externalId: record.externalId,
          rawId,
          matchMethod: job.ats ? "ats_identity" : canonicalUrl ? "canonical_url" : "source_record",
          sourceUrl: job.applyUrl,
          applyVia: connector.policy.applyVia,
          attribution: connector.policy.attribution,
        },
        at,
      );
      return inserted ? "new" : "updated";
    });
  }

  async function fail(
    target: TargetRow,
    runId: number,
    summary: RunSummary,
    outcome: Exclude<RunOutcome, "success">,
    error: string,
  ): Promise<RunSummary> {
    const at = now();
    const status = outcome === "blocked" ? "blocked" : "failed";
    await repository.finishRun(runId, { ...summary, status, finishedAt: at, error });
    await repository.recordTargetFailure(target.id, {
      at,
      error,
      health: outcome === "blocked" ? "blocked" : "failing",
      nextRunAt: nextRunAt(at, target.interval_minutes, outcome, target.consecutive_failures),
    });
    if (target.ats_board_id !== null && (outcome === "blocked" || outcome === "gone")) {
      await registry.recordBoardHealth(target.ats_board_id, outcome);
    }
    log.warn({ target: target.label, outcome, error }, "poll failed");
    return { ...summary, status, error };
  }

  return {
    /** Every verified, pollable board gets exactly one poll target. Idempotent. */
    async ensureTargets(): Promise<number> {
      let ensured = 0;
      for (const board of await registry.listPollableBoards()) {
        if (!connectors[board.provider]) continue;
        const config = boardTargetConfig(board.provider, board);
        await repository.upsertTarget(
          {
            connectorId: board.provider,
            atsBoardId: board.boardId,
            config,
            label: `${board.companyName} · ${board.provider}`,
            intervalMinutes: POLL_INTERVAL_MINUTES[board.priority],
          },
          now(),
        );
        ensured++;
      }
      for (const feed of feedTargets) {
        if (!connectors[feed.connectorId]) continue;
        await repository.upsertTarget({ ...feed, atsBoardId: null }, now());
        ensured++;
      }
      return ensured;
    },

    /**
     * Hourly. Sources whose terms require it (Himalayas) have expired jobs deleted, raw payloads included.
     * Other postings past their expiry are closed.
     */
    async expire(): Promise<{ purged: number; closed: number; deleted: number }> {
      const at = now();
      const purgeConnectors = new Set(
        Object.values(connectors)
          .filter((c) => c.policy.purgeOnExpiry)
          .map((c) => c.id),
      );
      const purgeTargets = (await repository.listTargets())
        .filter((t) => purgeConnectors.has(t.connector_id))
        .map((t) => t.id);
      const purged = await repository.purgeExpiredFromTargets(purgeTargets, at);
      const closed = await repository.closeExpired(at);
      // Posted more than 60 days ago (ADR 0011): the job, its listings and its raw payloads, in one transaction.
      const deleted = await transaction((tx) => tx.deleteOldPostings(ageCutoffs(at).deleteBefore));
      if (purged || closed || deleted) log.info({ purged, closed, deleted }, "expired postings handled");
      return { purged, closed, deleted };
    },

    /**
     * On start-up: re-tags every stored job whose level and role tags came from an older rules version,
     * from its stored title and description. Batched, so ten thousand jobs take a couple of seconds.
     */
    async retag(batchSize = 500): Promise<number> {
      let retagged = 0;
      let afterId = 0;
      for (;;) {
        const rows = await repository.listPostingsToRetag(JOB_TAG_RULES_VERSION, afterId, batchSize);
        if (rows.length === 0) break;
        await repository.setPostingTags(
          rows.map((r) => ({
            id: r.id,
            tags: tagJob({
              title: r.title,
              companyName: r.company_name,
              descriptionText: r.description_text,
              employmentType: r.employment_type,
            }),
          })),
          JOB_TAG_RULES_VERSION,
        );
        retagged += rows.length;
        afterId = rows[rows.length - 1]!.id;
      }
      if (retagged) log.info({ retagged, rulesVersion: JOB_TAG_RULES_VERSION }, "jobs re-tagged");
      return retagged;
    },

    /** For the "Last checked" line on the Jobs page. */
    async freshness(): Promise<Freshness> {
      const f = await repository.freshness(now());
      return { lastCheckedAt: f.lastOkAt?.toISOString() ?? null, checking: f.checking, failing: f.failing };
    },

    /**
     * "Check now": every source becomes due, except ones checked more recently than their terms allow
     * (each connector's minIntervalMinutes). The poller then picks them up. Returns how many became due.
     */
    async requestRefresh(): Promise<number> {
      const at = now();
      let queued = 0;
      for (const connector of Object.values(connectors)) {
        const checkedAfter = new Date(at.getTime() - connector.policy.minIntervalMinutes * 60_000);
        queued += await repository.makeTargetsDue(connector.id, checkedAfter, at);
      }
      if (queued) log.info({ queued }, "check now: sources made due");
      return queued;
    },

    async dueTargetIds(limit = 50): Promise<number[]> {
      return (await repository.listDueTargets(now(), limit)).map((t) => t.id);
    },

    async runTarget(targetId: number): Promise<RunSummary> {
      const target = await repository.getTarget(targetId);
      if (!target) throw new Error(`No source target ${targetId}`);
      const connector = connectors[target.connector_id];
      if (!connector) throw new Error(`No connector "${target.connector_id}" for target ${targetId}`);

      const startedAt = now();
      const runId = await repository.startRun(target.id, startedAt);
      const summary: RunSummary = {
        targetId,
        status: "succeeded",
        pages: 0,
        recordsSeen: 0,
        recordsChanged: 0,
        rejected: 0,
        tooOld: 0,
        jobsNew: 0,
        jobsClosed: 0,
        error: null,
      };

      try {
        const config = connector.configSchema.parse(target.config);
        const lookups = new Map<string, Promise<CompanyRef | null>>();
        const company =
          target.ats_board_id !== null
            ? await registry.boardContext(target.ats_board_id)
            : (name: string) => {
                // One lookup per company name per run: feeds repeat employers.
                let found = lookups.get(name);
                if (!found) lookups.set(name, (found = registry.findCompanyByName(name)));
                return found;
              };
        const fingerprints = await repository.listingFingerprints(target.id);
        const controller = new AbortController();
        const ctx = { http, signal: controller.signal, now };

        const seen = new Set<string>();
        const unchanged: string[] = [];
        let cursor: unknown = null;
        do {
          const page = await connector.fetchPage(ctx, config, cursor);
          summary.pages++;
          for (const record of page.records) {
            if (seen.has(record.externalId)) continue; // a source listing a job twice
            seen.add(record.externalId);
            summary.recordsSeen++;
            const json = stableStringify(record.payload);
            const hash = sha256Hex(json);
            if (fingerprints.get(record.externalId) === hash) {
              unchanged.push(record.externalId);
              continue;
            }
            const result = await ingestRecord(target, connector, config, record, { json, hash }, company, startedAt);
            if (result === "rejected") summary.rejected++;
            else if (result === "too_old") summary.tooOld++;
            else {
              summary.recordsChanged++;
              if (result === "new") summary.jobsNew++;
            }
          }
          cursor = page.next;
        } while (cursor !== null);

        await repository.markListingsSeen(target.id, unchanged, startedAt);

        if (connector.capabilities.completeSnapshot) {
          // An empty listing from a board that had jobs is more likely an API glitch than a mass takedown.
          const active = await repository.countActiveListings(target.id);
          if (seen.size === 0 && active >= EMPTY_LISTING_GUARD) {
            summary.error = `Empty listing (expected ~${active}); closure skipped this run`;
            log.warn({ target: target.label, active }, summary.error);
          } else {
            summary.jobsClosed = await repository.applyClosure(target.id, [...seen], startedAt);
          }
        }

        const finishedAt = now();
        await repository.finishRun(runId, { ...summary, status: "succeeded", finishedAt });
        await repository.recordTargetSuccess(
          target.id,
          finishedAt,
          nextRunAt(finishedAt, target.interval_minutes, "success", 0),
        );
        if (target.ats_board_id !== null && target.health !== "ok") {
          await registry.recordBoardHealth(target.ats_board_id, "ok");
        }
        log.info({ target: target.label, ...summary }, "poll succeeded");
        return summary;
      } catch (err) {
        if (err instanceof BlockedError) return fail(target, runId, summary, "blocked", err.message);
        if (err instanceof HttpStatusError && (err.status === 404 || err.status === 410)) {
          return fail(target, runId, summary, "gone", err.message);
        }
        if (err instanceof TransientHttpError || err instanceof HttpStatusError) {
          return fail(target, runId, summary, "transient", err.message);
        }
        if (err instanceof ZodError || err instanceof SyntaxError) {
          return fail(target, runId, summary, "transient", `Unexpected response shape: ${err.message.slice(0, 300)}`);
        }
        // A programming error: record it, so the Sources page shows it, then surface it.
        await fail(target, runId, summary, "transient", err instanceof Error ? err.message : String(err));
        throw err;
      }
    },
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
