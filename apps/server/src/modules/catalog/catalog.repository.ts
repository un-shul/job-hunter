import type {
  AtsJobRef,
  Compensation,
  EmploymentType,
  JobTags,
  LocationFit,
  NormalizedLocation,
  RemoteEligibility,
  WorkplaceType,
} from "@jobhunter/core";
import { sql, type Selectable } from "kysely";
import type { Db } from "../../platform/db/database";
import type {
  IngestionRunTable,
  JobPostingSourceTable,
  RunStatus,
  SourceTargetTable,
  TargetHealth,
} from "../../platform/db/schema";

export type TargetRow = Selectable<SourceTargetTable>;
export type RunRow = Selectable<IngestionRunTable>;

export interface TargetInput {
  connectorId: string;
  atsBoardId: number | null;
  /** Must already be validated by the connector's configSchema. */
  config: Record<string, unknown>;
  label: string;
  intervalMinutes: number;
}

export interface RunResult {
  status: Exclude<RunStatus, "running">;
  finishedAt: Date;
  pages: number;
  recordsSeen: number;
  recordsChanged: number;
  jobsNew: number;
  jobsClosed: number;
  error: string | null;
}

/** A posting ready to store: already sanitized, analysed and fingerprinted by the service. */
export interface PostingInput {
  companyId: number | null;
  companyName: string;
  title: string;
  normalizedTitle: string;
  descriptionHtml: string | null;
  descriptionText: string | null;
  locations: NormalizedLocation[];
  workplaceType: WorkplaceType | null;
  remoteEligibility: RemoteEligibility | null;
  employmentType: EmploymentType | null;
  compensation: Compensation | null;
  locationFit: LocationFit;
  /** Level and role, with the rules version that made them (core JOB_TAG_RULES_VERSION). */
  tags: JobTags & { rulesVersion: number };
  postedAt: Date | null;
  expiresAt: Date | null;
  applyUrl: string;
  /** Set only when it's the posting's identity (no ATS reference). */
  canonicalUrl: string | null;
  ats: AtsJobRef | null;
  isLead: boolean;
  contentHash: string;
}

export interface ListingInput {
  postingId: number;
  targetId: number;
  externalId: string;
  rawId: number;
  matchMethod: Selectable<JobPostingSourceTable>["match_method"];
  sourceUrl: string | null;
  applyVia: "employer" | "source_link";
  attribution: { label: string; href: string } | null;
}

const ids = (values: string[]) => sql`${values}::text[]`;

export function createCatalogRepository(db: Db) {
  return {
    // ---- Targets and runs ----------------------------------------------------------------------

    /**
     * Idempotent on (connector, config). jsonb compares semantically, so key order doesn't matter.
     * A new target is due immediately, judged by the app's clock rather than the database's.
     */
    async upsertTarget(input: TargetInput, at: Date): Promise<TargetRow> {
      return db
        .insertInto("source_target")
        .values({
          connector_id: input.connectorId,
          ats_board_id: input.atsBoardId,
          config: JSON.stringify(input.config),
          label: input.label,
          interval_minutes: input.intervalMinutes,
          next_run_at: at,
          created_at: at,
          updated_at: at,
        })
        .onConflict((oc) =>
          oc.columns(["connector_id", "config"]).doUpdateSet((eb) => ({
            label: eb.ref("excluded.label"),
            interval_minutes: eb.ref("excluded.interval_minutes"),
            ats_board_id: eb.ref("excluded.ats_board_id"),
            updated_at: at,
          })),
        )
        .returningAll()
        .executeTakeFirstOrThrow();
    },

    async getTarget(targetId: number): Promise<TargetRow | undefined> {
      return db.selectFrom("source_target").selectAll().where("id", "=", targetId).executeTakeFirst();
    },

    async listTargets(): Promise<TargetRow[]> {
      return db.selectFrom("source_target").selectAll().orderBy("label").execute();
    },

    /**
     * "Check now": makes a connector's enabled targets due, except ones checked since `checkedAfter`, so a
     * source is never polled more often than its terms allow. Returns how many became due.
     */
    async makeTargetsDue(connectorId: string, checkedAfter: Date, at: Date): Promise<number> {
      const rows = await db
        .updateTable("source_target")
        .set({ next_run_at: at })
        .where("enabled", "=", true)
        .where("connector_id", "=", connectorId)
        .where("next_run_at", ">", at)
        .where((eb) => eb.or([eb("last_run_at", "is", null), eb("last_run_at", "<", checkedAfter)]))
        .returning("id")
        .execute();
      return rows.length;
    },

    /** For the "Last checked" line: the latest success, sources due or running now, and failing ones. */
    async freshness(at: Date): Promise<{ lastOkAt: Date | null; checking: number; failing: number }> {
      const row = await db
        .selectFrom("source_target")
        .select([
          sql<Date | null>`max(last_ok_at)`.as("last_ok_at"),
          sql<string>`count(*) FILTER (WHERE next_run_at <= ${at})`.as("due"),
          sql<string>`count(*) FILTER (WHERE health IN ('failing', 'blocked'))`.as("failing"),
          sql<string>`(SELECT count(*) FROM ingestion_run r WHERE r.status = 'running'
            AND r.started_at > ${new Date(at.getTime() - 15 * 60_000)})`.as("running"),
        ])
        .where("enabled", "=", true)
        .executeTakeFirstOrThrow();
      return {
        lastOkAt: row.last_ok_at,
        checking: Number(row.due) + Number(row.running),
        failing: Number(row.failing),
      };
    },

    async listDueTargets(now: Date, limit: number): Promise<TargetRow[]> {
      return db
        .selectFrom("source_target")
        .selectAll()
        .where("enabled", "=", true)
        .where("next_run_at", "<=", now)
        .orderBy("next_run_at")
        .limit(limit)
        .execute();
    },

    async startRun(targetId: number, at: Date): Promise<number> {
      const run = await db
        .insertInto("ingestion_run")
        .values({ source_target_id: targetId, started_at: at })
        .returning("id")
        .executeTakeFirstOrThrow();
      return run.id;
    },

    async finishRun(runId: number, result: RunResult): Promise<void> {
      await db
        .updateTable("ingestion_run")
        .set({
          status: result.status,
          finished_at: result.finishedAt,
          pages: result.pages,
          records_seen: result.recordsSeen,
          records_changed: result.recordsChanged,
          jobs_new: result.jobsNew,
          jobs_closed: result.jobsClosed,
          error: result.error,
        })
        .where("id", "=", runId)
        .execute();
    },

    async getRun(runId: number): Promise<RunRow | undefined> {
      return db.selectFrom("ingestion_run").selectAll().where("id", "=", runId).executeTakeFirst();
    },

    async recordTargetSuccess(targetId: number, at: Date, nextRunAt: Date): Promise<void> {
      await db
        .updateTable("source_target")
        .set({
          health: "ok",
          last_run_at: at,
          last_ok_at: at,
          last_error: null,
          consecutive_failures: 0,
          next_run_at: nextRunAt,
          updated_at: at,
        })
        .where("id", "=", targetId)
        .execute();
    },

    async recordTargetFailure(
      targetId: number,
      failure: { at: Date; error: string; health: Exclude<TargetHealth, "ok" | "unknown">; nextRunAt: Date },
    ): Promise<void> {
      await db
        .updateTable("source_target")
        .set((eb) => ({
          health: failure.health,
          last_run_at: failure.at,
          last_error: failure.error,
          consecutive_failures: eb("consecutive_failures", "+", 1),
          next_run_at: failure.nextRunAt,
          updated_at: failure.at,
        }))
        .where("id", "=", targetId)
        .execute();
    },

    // ---- Ingestion -----------------------------------------------------------------------------

    /** externalId -> content hash of the version currently linked, for cheap "unchanged" detection. */
    async listingFingerprints(targetId: number): Promise<Map<string, string>> {
      const rows = await db
        .selectFrom("job_posting_source as s")
        .innerJoin("raw_job_record as r", "r.id", "s.raw_job_record_id")
        .select(["s.external_id", "r.content_hash"])
        .where("s.source_target_id", "=", targetId)
        .execute();
      return new Map(rows.map((r) => [r.external_id, r.content_hash]));
    },

    /** Stores a payload version once. Returns its id, whether it was just inserted or already there. */
    async insertRawRecord(targetId: number, externalId: string, contentHash: string, payloadJson: string, at: Date) {
      const row = await db
        .insertInto("raw_job_record")
        .values({
          source_target_id: targetId,
          external_id: externalId,
          content_hash: contentHash,
          payload: payloadJson,
          fetched_at: at,
        })
        .onConflict((oc) =>
          oc.columns(["source_target_id", "external_id", "content_hash"]).doUpdateSet({ fetched_at: at }),
        )
        .returning("id")
        .executeTakeFirstOrThrow();
      return row.id;
    },

    async findPostingIdForListing(targetId: number, externalId: string): Promise<number | null> {
      const row = await db
        .selectFrom("job_posting_source")
        .select("job_posting_id")
        .where("source_target_id", "=", targetId)
        .where("external_id", "=", externalId)
        .executeTakeFirst();
      return row?.job_posting_id ?? null;
    },

    /**
     * Insert or update by identity: the ATS reference first, then the canonical URL, then the listing's
     * existing posting. The schema's unique constraints guarantee one row per real job.
     */
    async upsertPosting(
      input: PostingInput,
      at: Date,
      existingId: number | null,
    ): Promise<{ id: number; inserted: boolean }> {
      const values = {
        company_id: input.companyId,
        company_name: input.companyName,
        title: input.title,
        normalized_title: input.normalizedTitle,
        description_html: input.descriptionHtml,
        description_text: input.descriptionText,
        locations: JSON.stringify(input.locations),
        workplace_type: input.workplaceType,
        remote_eligibility: input.remoteEligibility ? JSON.stringify(input.remoteEligibility) : null,
        employment_type: input.employmentType,
        compensation: input.compensation ? JSON.stringify(input.compensation) : null,
        location_fit: input.locationFit,
        level_fit: input.tags.levelFit,
        level_reason: input.tags.levelReason,
        role_family: input.tags.roleFamily,
        tag_rules_version: input.tags.rulesVersion,
        posted_at: input.postedAt,
        expires_at: input.expiresAt,
        apply_url: input.applyUrl,
        canonical_url: input.canonicalUrl,
        ats_provider: input.ats?.provider ?? null,
        ats_board_key: input.ats?.boardKey ?? null,
        ats_job_id: input.ats?.jobId ?? null,
        is_lead: input.isLead,
        content_hash: input.contentHash,
        last_seen_at: at,
        status: "open" as const,
        closed_at: null,
      };
      const update = { ...values, updated_at: at };

      if (existingId !== null) {
        await db.updateTable("job_posting").set(update).where("id", "=", existingId).execute();
        return { id: existingId, inserted: false };
      }

      const insert = db.insertInto("job_posting").values({ ...values, first_seen_at: at });
      const returning = ["id", sql<boolean>`(xmax = 0)`.as("inserted")] as const;
      const row = input.ats
        ? await insert
            .onConflict((oc) => oc.constraint("job_posting_ats_identity").doUpdateSet(update))
            .returning(returning)
            .executeTakeFirstOrThrow()
        : input.canonicalUrl
          ? await insert
              .onConflict((oc) => oc.column("canonical_url").where("canonical_url", "is not", null).doUpdateSet(update))
              .returning(returning)
              .executeTakeFirstOrThrow()
          : await insert.returning(returning).executeTakeFirstOrThrow();
      return { id: row.id, inserted: row.inserted };
    },

    /** Postings tagged by an older rules version, in id order, one batch at a time. */
    async listPostingsToRetag(rulesVersion: number, afterId: number, limit: number) {
      return db
        .selectFrom("job_posting")
        .select(["id", "title", "company_name", "description_text", "employment_type"])
        .where("tag_rules_version", "<", rulesVersion)
        .where("id", ">", afterId)
        .orderBy("id")
        .limit(limit)
        .execute();
    },

    /** One statement per batch. Re-tagging isn't a content change, so updated_at is left alone. */
    async setPostingTags(rows: { id: number; tags: JobTags }[], rulesVersion: number): Promise<void> {
      if (rows.length === 0) return;
      const values = sql.join(
        rows.map((r) => sql`(${r.id}::int, ${r.tags.levelFit}, ${r.tags.levelReason}, ${r.tags.roleFamily})`),
      );
      await sql`
        UPDATE job_posting AS p
        SET level_fit = v.level_fit, level_reason = v.level_reason, role_family = v.role_family,
            tag_rules_version = ${rulesVersion}
        FROM (VALUES ${values}) AS v(id, level_fit, level_reason, role_family)
        WHERE p.id = v.id
      `.execute(db);
    },

    async upsertListing(input: ListingInput, at: Date): Promise<void> {
      const fields = {
        job_posting_id: input.postingId,
        raw_job_record_id: input.rawId,
        match_method: input.matchMethod,
        source_url: input.sourceUrl,
        apply_via: input.applyVia,
        attribution: input.attribution ? JSON.stringify(input.attribution) : null,
        last_seen_at: at,
        missed_runs: 0,
        removed_at: null,
      };
      await db
        .insertInto("job_posting_source")
        .values({ ...fields, source_target_id: input.targetId, external_id: input.externalId, first_seen_at: at })
        .onConflict((oc) => oc.columns(["source_target_id", "external_id"]).doUpdateSet(fields))
        .execute();
    },

    /** Unchanged listings seen again: refresh presence and reopen any posting that had been closed. */
    async markListingsSeen(targetId: number, externalIds: string[], at: Date): Promise<void> {
      if (externalIds.length === 0) return;
      await db
        .updateTable("job_posting_source")
        .set({ last_seen_at: at, missed_runs: 0, removed_at: null })
        .where("source_target_id", "=", targetId)
        .where(sql<boolean>`external_id = ANY(${ids(externalIds)})`)
        .execute();
      await db
        .updateTable("job_posting")
        .set({ last_seen_at: at, status: "open", closed_at: null })
        .where(
          "id",
          "in",
          db
            .selectFrom("job_posting_source")
            .select("job_posting_id")
            .where("source_target_id", "=", targetId)
            .where(sql<boolean>`external_id = ANY(${ids(externalIds)})`),
        )
        .execute();
    },

    async countActiveListings(targetId: number): Promise<number> {
      const row = await db
        .selectFrom("job_posting_source")
        .select((eb) => eb.fn.countAll<string>().as("n"))
        .where("source_target_id", "=", targetId)
        .where("removed_at", "is", null)
        .executeTakeFirstOrThrow();
      return Number(row.n);
    },

    /**
     * After a *successful, complete* run: listings this run didn't contain miss one more run, and after two
     * misses count as removed. A posting closes when no source still lists it. Returns the number closed.
     */
    async applyClosure(targetId: number, seenExternalIds: string[], at: Date): Promise<number> {
      await db
        .updateTable("job_posting_source")
        .set((eb) => ({
          missed_runs: eb("missed_runs", "+", 1),
          removed_at: sql<Date | null>`CASE WHEN missed_runs + 1 >= 2 THEN ${at}::timestamptz ELSE NULL END`,
        }))
        .where("source_target_id", "=", targetId)
        .where("removed_at", "is", null)
        .where(sql<boolean>`NOT (external_id = ANY(${ids(seenExternalIds)}))`)
        .execute();

      const closed = await db
        .updateTable("job_posting as p")
        .set({ status: "closed", closed_at: at, updated_at: at })
        .where("p.status", "=", "open")
        .where((eb) =>
          eb.and([
            eb.exists(
              eb
                .selectFrom("job_posting_source as s")
                .select("s.id")
                .whereRef("s.job_posting_id", "=", "p.id")
                .where("s.source_target_id", "=", targetId),
            ),
            eb.not(
              eb.exists(
                eb
                  .selectFrom("job_posting_source as s")
                  .select("s.id")
                  .whereRef("s.job_posting_id", "=", "p.id")
                  .where("s.removed_at", "is", null),
              ),
            ),
          ]),
        )
        .returning("p.id")
        .execute();
      return closed.length;
    },

    // ---- Expiry --------------------------------------------------------------------------------

    /**
     * Sources whose terms require removing expired jobs (Himalayas): delete postings past expiry that only
     * these targets list, then their raw payloads. A posting another source also lists is kept, because that
     * source's terms govern it. Returns the number deleted.
     */
    async purgeExpiredFromTargets(targetIds: number[], at: Date): Promise<number> {
      if (targetIds.length === 0) return 0;
      const deleted = await db
        .deleteFrom("job_posting as p")
        .where("p.expires_at", "<", at)
        .where((eb) =>
          eb.and([
            eb.exists(
              eb
                .selectFrom("job_posting_source as s")
                .select("s.id")
                .whereRef("s.job_posting_id", "=", "p.id")
                .where("s.source_target_id", "in", targetIds),
            ),
            eb.not(
              eb.exists(
                eb
                  .selectFrom("job_posting_source as s")
                  .select("s.id")
                  .whereRef("s.job_posting_id", "=", "p.id")
                  .where("s.source_target_id", "not in", targetIds),
              ),
            ),
          ]),
        )
        .returning("p.id")
        .execute(); // listings go with them (ON DELETE CASCADE)

      await db
        .deleteFrom("raw_job_record as r")
        .where("r.source_target_id", "in", targetIds)
        .where((eb) =>
          eb.not(
            eb.exists(
              eb
                .selectFrom("job_posting_source as s")
                .select("s.id")
                .whereRef("s.source_target_id", "=", "r.source_target_id")
                .whereRef("s.external_id", "=", "r.external_id"),
            ),
          ),
        )
        .execute();
      return deleted.length;
    },

    /**
     * Deletes postings posted before `before` (ADR 0011), with their listings and raw payloads. A job with no
     * posting date ages from when we first saw it, but is deleted only once closed: while its source still
     * lists it, deleting it would bring it straight back as "new". Returns the number of postings deleted.
     */
    async deleteOldPostings(before: Date): Promise<number> {
      // A job you applied to is your history: it's never deleted for age.
      const old = sql<boolean>`least(coalesce(p.posted_at, p.first_seen_at), p.first_seen_at) < ${before}
        AND (p.posted_at IS NOT NULL OR p.status = 'closed')
        AND NOT EXISTS (SELECT 1 FROM job_mark m WHERE m.job_posting_id = p.id AND m.state = 'applied')`;
      // Listings first: they reference the raw payloads, and they tell us which payloads to delete.
      const listings = await sql<{ source_target_id: number; external_id: string }>`
        DELETE FROM job_posting_source s USING job_posting p
        WHERE s.job_posting_id = p.id AND ${old}
        RETURNING s.source_target_id, s.external_id
      `.execute(db);
      const postings = await sql<{ id: number }>`DELETE FROM job_posting p WHERE ${old} RETURNING p.id`.execute(db);
      if (listings.rows.length > 0) {
        // Every stored version of those listings. Payloads of rejected records have no listing and are kept.
        await sql`
          DELETE FROM raw_job_record r
          USING unnest(${listings.rows.map((l) => l.source_target_id)}::int[],
                       ${listings.rows.map((l) => l.external_id)}::text[]) AS k(source_target_id, external_id)
          WHERE r.source_target_id = k.source_target_id AND r.external_id = k.external_id
        `.execute(db);
      }
      return postings.rows.length;
    },

    /** Any other posting past its source's expiry date is closed (kept, not deleted). */
    async closeExpired(at: Date): Promise<number> {
      const closed = await db
        .updateTable("job_posting")
        .set({ status: "closed", closed_at: at, updated_at: at })
        .where("status", "=", "open")
        .where("expires_at", "<", at)
        .returning("id")
        .execute();
      return closed.length;
    },
  };
}

export type CatalogRepository = ReturnType<typeof createCatalogRepository>;
