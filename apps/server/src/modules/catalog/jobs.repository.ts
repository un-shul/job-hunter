import { ENGINEERING_TITLE_PATTERN_PG, type JobListQuery } from "@jobhunter/core";
import { sql } from "kysely";
import type { Db } from "../../platform/db/database";

/** Read side of the catalog: browsing jobs, visits and source health. Writes live in catalog.repository. */

export interface SourceRef {
  label: string;
  connector: string;
  attribution: { label: string; href: string } | null;
}

export function createJobsRepository(db: Db) {
  /** Filters shared by the list and its counts. Each count leaves out the one filter it explains. */
  function filtered(q: JobListQuery, since: Date | null, apply: { fit: boolean; roles: boolean }) {
    let query = db.selectFrom("job_posting as p").where("p.status", "=", "open");
    if (apply.fit) query = query.where("p.location_fit", "in", q.fit);
    if (q.view === "new" && since) query = query.where("p.first_seen_at", ">", since);
    if (q.q) query = query.where(sql<boolean>`p.search_tsv @@ websearch_to_tsquery('english', ${q.q})`);
    if (q.companyId) query = query.where("p.company_id", "=", q.companyId);
    if (apply.roles && q.engineeringOnly) query = query.where(sql<boolean>`p.title ~* ${ENGINEERING_TITLE_PATTERN_PG}`);
    return query;
  }

  const activeSources = sql<SourceRef[]>`(
    SELECT coalesce(
      jsonb_agg(DISTINCT jsonb_build_object('label', t.label, 'connector', t.connector_id, 'attribution', s.attribution)),
      '[]'::jsonb)
    FROM job_posting_source s JOIN source_target t ON t.id = s.source_target_id
    WHERE s.job_posting_id = p.id AND s.removed_at IS NULL
  )`;

  return {
    async listJobs(q: JobListQuery, since: Date | null) {
      const base = filtered(q, since, { fit: true, roles: true });
      const rows = await base
        .select([
          "p.id",
          "p.title",
          "p.company_name",
          "p.company_id",
          "p.locations",
          "p.workplace_type",
          "p.remote_eligibility",
          "p.location_fit",
          "p.first_seen_at",
          "p.posted_at",
          "p.apply_url",
          activeSources.as("sources"),
        ])
        .$if(!!q.q, (qb) => qb.orderBy(sql`ts_rank(p.search_tsv, websearch_to_tsquery('english', ${q.q}))`, "desc"))
        .orderBy("p.first_seen_at", "desc")
        .orderBy("p.id", "desc")
        .limit(q.limit)
        .offset(q.offset)
        .execute();

      const count = (qb: ReturnType<typeof filtered>) =>
        qb
          .select((eb) => eb.fn.countAll<string>().as("n"))
          .executeTakeFirstOrThrow()
          .then((r) => Number(r.n));
      const [total, totalAllRoles, fitRows] = await Promise.all([
        count(base),
        count(filtered(q, since, { fit: true, roles: false })),
        filtered(q, since, { fit: false, roles: true })
          .select(["p.location_fit", (eb) => eb.fn.countAll<string>().as("n")])
          .groupBy("p.location_fit")
          .execute(),
      ]);
      const fitCounts = { india: 0, remote_india: 0, unknown: 0, mismatch: 0 };
      for (const r of fitRows) fitCounts[r.location_fit] = Number(r.n);
      return { rows, total, totalAllRoles, fitCounts };
    },

    async getJob(id: number) {
      const posting = await db
        .selectFrom("job_posting as p")
        .selectAll("p")
        .select(activeSources.as("sources"))
        .where("p.id", "=", id)
        .executeTakeFirst();
      if (!posting) return null;
      const listings = await db
        .selectFrom("job_posting_source as s")
        .innerJoin("source_target as t", "t.id", "s.source_target_id")
        .select([
          "t.label",
          "t.connector_id",
          "s.attribution",
          "s.source_url",
          "s.apply_via",
          "s.first_seen_at",
          "s.last_seen_at",
          "s.removed_at",
        ])
        .where("s.job_posting_id", "=", id)
        .orderBy("s.first_seen_at")
        .execute();
      return { posting, listings };
    },

    async getUiState(key: string): Promise<Record<string, unknown> | null> {
      const row = await db.selectFrom("ui_state").select("value").where("key", "=", key).executeTakeFirst();
      return row?.value ?? null;
    },

    async setUiState(key: string, value: Record<string, unknown>, at: Date): Promise<void> {
      await db
        .insertInto("ui_state")
        .values({ key, value: JSON.stringify(value), updated_at: at })
        .onConflict((oc) => oc.column("key").doUpdateSet({ value: JSON.stringify(value), updated_at: at }))
        .execute();
    },

    async sourceStatuses() {
      return db
        .selectFrom("source_target as t")
        .selectAll("t")
        .select(
          sql<string>`(
            SELECT count(DISTINCT s.job_posting_id) FROM job_posting_source s
            JOIN job_posting p ON p.id = s.job_posting_id
            WHERE s.source_target_id = t.id AND s.removed_at IS NULL AND p.status = 'open'
          )`.as("open_jobs"),
        )
        .orderBy("t.label")
        .execute();
    },

    /** Companies we know about but can't poll: a board without a poll target, or no board at all. */
    async blindSpots() {
      const withBoard = db
        .selectFrom("company as c")
        .innerJoin("ats_board as b", "b.company_id", "c.id")
        .select(["c.id as company_id", "c.name as company_name", sql<string | null>`b.provider`.as("provider")])
        .where((eb) =>
          eb.not(eb.exists(eb.selectFrom("source_target as t").select("t.id").whereRef("t.ats_board_id", "=", "b.id"))),
        );
      const withoutBoard = db
        .selectFrom("company as c")
        .select(["c.id as company_id", "c.name as company_name", sql<string | null>`NULL::text`.as("provider")])
        .where((eb) =>
          eb.not(eb.exists(eb.selectFrom("ats_board as b").select("b.id").whereRef("b.company_id", "=", "c.id"))),
        );
      return withBoard.unionAll(withoutBoard).orderBy("company_name").execute();
    },
  };
}

export type JobsRepository = ReturnType<typeof createJobsRepository>;
