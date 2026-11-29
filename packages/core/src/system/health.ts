import { z } from "zod";

/** Workers record a heartbeat every minute; three missed beats means they are not running. */
export const HEARTBEAT_STALE_AFTER_SECONDS = 180;

/** Contract for `GET /api/health`, shared by the server (output validation) and the web UI. */
export const HealthReportSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  checkedAt: z.iso.datetime(),
  database: z.object({
    ok: z.boolean(),
    latencyMs: z.number().nonnegative().nullable(),
    error: z.string().nullable(),
  }),
  queue: z.object({
    ok: z.boolean(),
    error: z.string().nullable(),
  }),
  worker: z.object({
    ok: z.boolean(),
    lastHeartbeatAt: z.iso.datetime().nullable(),
    staleAfterSeconds: z.number().int().positive(),
  }),
});
export type HealthReport = z.infer<typeof HealthReportSchema>;

/** What the service layer observed. The domain decides what it means. */
export interface HealthFacts {
  checkedAt: Date;
  database: { ok: true; latencyMs: number } | { ok: false; error: string };
  queue: { ok: true } | { ok: false; error: string };
  lastHeartbeatAt: Date | null;
}

export function isHeartbeatFresh(
  lastHeartbeatAt: Date | null,
  now: Date,
  staleAfterSeconds: number = HEARTBEAT_STALE_AFTER_SECONDS,
): boolean {
  if (lastHeartbeatAt === null) return false;
  // A heartbeat slightly in the future (clock skew between processes) counts as fresh.
  return now.getTime() - lastHeartbeatAt.getTime() <= staleAfterSeconds * 1000;
}

export function assessHealth(facts: HealthFacts): HealthReport {
  const workerOk = isHeartbeatFresh(facts.lastHeartbeatAt, facts.checkedAt);
  const allOk = facts.database.ok && facts.queue.ok && workerOk;

  return {
    status: allOk ? "ok" : "degraded",
    checkedAt: facts.checkedAt.toISOString(),
    database: facts.database.ok
      ? { ok: true, latencyMs: Math.round(facts.database.latencyMs * 10) / 10, error: null }
      : { ok: false, latencyMs: null, error: facts.database.error },
    queue: facts.queue.ok ? { ok: true, error: null } : { ok: false, error: facts.queue.error },
    worker: {
      ok: workerOk,
      lastHeartbeatAt: facts.lastHeartbeatAt?.toISOString() ?? null,
      staleAfterSeconds: HEARTBEAT_STALE_AFTER_SECONDS,
    },
  };
}
