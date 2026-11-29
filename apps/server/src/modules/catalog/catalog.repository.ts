import type { Selectable } from "kysely";
import type { Db } from "../../platform/db/database";
import type { IngestionRunTable, RunStatus, SourceTargetTable, TargetHealth } from "../../platform/db/schema";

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

/**
 * Persistence for poll targets and ingestion runs.
 * Posting upserts and closure SQL arrive in Phase 1.4, together with the ingestion pipeline that uses them.
 */
export function createCatalogRepository(db: Db) {
  return {
    /** Idempotent on (connector, config). jsonb compares semantically, so key order doesn't matter. */
    async upsertTarget(input: TargetInput): Promise<TargetRow> {
      return db
        .insertInto("source_target")
        .values({
          connector_id: input.connectorId,
          ats_board_id: input.atsBoardId,
          config: JSON.stringify(input.config),
          label: input.label,
          interval_minutes: input.intervalMinutes,
        })
        .onConflict((oc) =>
          oc.columns(["connector_id", "config"]).doUpdateSet((eb) => ({
            label: eb.ref("excluded.label"),
            interval_minutes: eb.ref("excluded.interval_minutes"),
            ats_board_id: eb.ref("excluded.ats_board_id"),
            updated_at: new Date(),
          })),
        )
        .returningAll()
        .executeTakeFirstOrThrow();
    },

    async listTargets(): Promise<TargetRow[]> {
      return db.selectFrom("source_target").selectAll().orderBy("label").execute();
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

    async getRun(runId: number): Promise<RunRow | undefined> {
      return db.selectFrom("ingestion_run").selectAll().where("id", "=", runId).executeTakeFirst();
    },
  };
}

export type CatalogRepository = ReturnType<typeof createCatalogRepository>;
