import {
  LEVEL_FITS,
  LocationFitSchema,
  JobStatusSchema,
  MATCH_POINTS,
  ROLE_FAMILIES,
  type JobMark,
  targetPoints,
  type JobListQuery,
  type MatchTarget,
} from "@jobhunter/core";
import { sql, type RawBuilder } from "kysely";
import type { Db } from "../../platform/db/database";

/** Read side of the catalog: browsing jobs, visits and source health. Writes live in catalog.repository. */

export interface SourceRef {
  label: string;
  connector: string;
  attribution: { label: string; href: string } | null;
}

type Facet = "fit" | "level" | "role" | "age" | "status";

/** Your mark on the job (applied, hidden) or null. A primary-key lookup per row. */
const MARK = sql<JobMark | null>`(SELECT m.state FROM job_mark m WHERE m.job_posting_id = p.id)`;
const STATUS = sql<string>`coalesce(${MARK}, 'none')`;

/** The date a job's age counts from. Mirrors core `postedOn` (ADR 0011). */
const POSTED_ON = sql<Date>`least(coalesce(p.posted_at, p.first_seen_at), p.first_seen_at)`;

const DAY_MS = 86_400_000;
const pointsFor = (column: string, points: Readonly<Record<string, number>>) =>
  sql<number>`CASE ${sql.ref(column)} ${sql.join(
    Object.entries(points).map(([value, n]) => sql`WHEN ${value} THEN ${n}::int`),
    sql` `,
  )} ELSE 0 END`;

/** The "Best match" score in SQL, from the same points as core `matchScore` (jobs.test checks they agree). */
function matchSql(now: Date, target: MatchTarget) {
  const points = targetPoints(target);
  const fresh = MATCH_POINTS.freshness.map(
    ([days, n]) => sql`WHEN ${POSTED_ON} >= ${new Date(now.getTime() - days * DAY_MS)} THEN ${n}::int`,
  );
  return sql<number>`(${pointsFor("p.level_fit", points.level)} + ${pointsFor("p.role_family", points.role)}
    + ${pointsFor("p.location_fit", MATCH_POINTS.location)}
    + CASE WHEN p.company_id IS NOT NULL THEN ${MATCH_POINTS.knownCompany}::int ELSE 0 END
    + CASE ${sql.join(fresh, sql` `)} ELSE 0 END)`;
}

export function createJobsRepository(db: Db) {
  /** Filters shared by the list and its counts. A facet's counts leave out that facet's own filter. */
  function filtered(q: JobListQuery, archiveBefore: Date, except: Facet | null = null) {
    let query = db.selectFrom("job_posting as p").where("p.status", "=", "open");
    if (except !== "age" && !(q.age.includes("current") && q.age.includes("archived"))) {
      query = q.age.includes("current")
        ? query.where(sql<boolean>`${POSTED_ON} >= ${archiveBefore}`)
        : query.where(sql<boolean>`${POSTED_ON} < ${archiveBefore}`);
    }
    if (except !== "fit") query = query.where("p.location_fit", "in", q.fit);
    if (except !== "level") query = query.where("p.level_fit", "in", q.level);
    if (except !== "role") query = query.where("p.role_family", "in", q.role);
    if (q.q) query = query.where(sql<boolean>`p.search_tsv @@ websearch_to_tsquery('english', ${q.q})`);
    if (q.companyId) query = query.where("p.company_id", "=", q.companyId);
    if (except !== "status") query = query.where(sql<boolean>`${STATUS} IN (${sql.join(q.status)})`);
    return query;
  }

  /** Counts per value of one facet, for every value in `keys` (zero when absent). */
  async function countBy<K extends string>(
    q: JobListQuery,
    archiveBefore: Date,
    facet: Facet,
    value: RawBuilder<unknown>,
    keys: readonly K[],
  ): Promise<Record<K, number>> {
    const rows = await filtered(q, archiveBefore, facet)
      .select([sql<string>`${value}`.as("value"), (eb) => eb.fn.countAll<string>().as("n")])
      .groupBy(value)
      .execute();
    const counts = Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
    for (const r of rows) {
      const key = keys.find((k) => k === r.value); // the columns are CHECK-constrained to these values
      if (key) counts[key] = Number(r.n);
    }
    return counts;
  }

  const activeSources = sql<SourceRef[]>`(
    SELECT coalesce(
      jsonb_agg(DISTINCT jsonb_build_object('label', t.label, 'connector', t.connector_id, 'attribution', s.attribution)),
      '[]'::jsonb)
    FROM job_posting_source s JOIN source_target t ON t.id = s.source_target_id
    WHERE s.job_posting_id = p.id AND s.removed_at IS NULL
  )`;

  return {
    /** `archiveBefore`: jobs posted before this are archived. The service passes it, and `now`, from the app clock. */
    async listJobs(q: JobListQuery, archiveBefore: Date, now: Date) {
      const base = filtered(q, archiveBefore);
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
          "p.level_fit",
          "p.level_reason",
          "p.role_family",
          "p.first_seen_at",
          "p.posted_at",
          "p.apply_url",
          activeSources.as("sources"),
          MARK.as("mark"),
        ])
        .$if(q.sort === "match", (qb) =>
          qb.orderBy(matchSql(now, { levels: q.levelTargets, roles: q.roleTargets }), "desc"),
        )
        .$if(q.sort === "match" && !!q.q, (qb) =>
          qb.orderBy(sql`ts_rank(p.search_tsv, websearch_to_tsquery('english', ${q.q}))`, "desc"),
        )
        .$if(q.sort === "seen", (qb) => qb.orderBy("p.first_seen_at", "desc"))
        .orderBy(POSTED_ON, "desc")
        .orderBy("p.id", "desc")
        .limit(q.limit)
        .offset(q.offset)
        .execute();

      const [total, fitCounts, levelCounts, roleCounts, ageCounts, statusCounts] = await Promise.all([
        base
          .select((eb) => eb.fn.countAll<string>().as("n"))
          .executeTakeFirstOrThrow()
          .then((r) => Number(r.n)),
        countBy(q, archiveBefore, "fit", sql.ref("p.location_fit"), LocationFitSchema.options),
        countBy(q, archiveBefore, "level", sql.ref("p.level_fit"), LEVEL_FITS),
        countBy(q, archiveBefore, "role", sql.ref("p.role_family"), ROLE_FAMILIES),
        filtered(q, archiveBefore, "age")
          .select([
            sql<string>`count(*) FILTER (WHERE ${POSTED_ON} >= ${archiveBefore})`.as("current"),
            sql<string>`count(*) FILTER (WHERE ${POSTED_ON} < ${archiveBefore})`.as("archived"),
          ])
          .executeTakeFirstOrThrow()
          .then((r) => ({ current: Number(r.current), archived: Number(r.archived) })),
        countBy(q, archiveBefore, "status", STATUS, JobStatusSchema.options),
      ]);
      return { rows, total, fitCounts, levelCounts, roleCounts, ageCounts, statusCounts };
    },

    async getJob(id: number) {
      const posting = await db
        .selectFrom("job_posting as p")
        .selectAll("p")
        .select([activeSources.as("sources"), MARK.as("mark")])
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

    /** Marks a job applied or hidden, or clears its mark. False when there's no such job. */
    async setMark(id: number, mark: JobMark | null, at: Date): Promise<boolean> {
      const exists = await db.selectFrom("job_posting").select("id").where("id", "=", id).executeTakeFirst();
      if (!exists) return false;
      if (mark === null) {
        await db.deleteFrom("job_mark").where("job_posting_id", "=", id).execute();
      } else {
        await db
          .insertInto("job_mark")
          .values({ job_posting_id: id, state: mark, marked_at: at })
          .onConflict((oc) => oc.column("job_posting_id").doUpdateSet({ state: mark, marked_at: at }))
          .execute();
      }
      return true;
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
