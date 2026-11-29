import { assessHealth, type HealthFacts, type HealthReport } from "@jobhunter/core";
import type { SystemRepository } from "./system.repository";

export interface SystemServiceDeps {
  repository: SystemRepository;
  /** Resolves when the job queue answers; rejects with the reason otherwise. */
  probeQueue: () => Promise<void>;
  now: () => Date;
}

/** Collects facts about the running system. Deciding what they mean is the domain's job (assessHealth). */
export function createSystemService({ repository, probeQueue, now }: SystemServiceDeps) {
  return {
    async getHealth(): Promise<HealthReport> {
      const [database, queue, lastHeartbeatAt] = await Promise.all([
        repository.ping().then(
          (latencyMs): HealthFacts["database"] => ({ ok: true, latencyMs }),
          (err: unknown): HealthFacts["database"] => ({ ok: false, error: describe(err) }),
        ),
        probeQueue().then(
          (): HealthFacts["queue"] => ({ ok: true }),
          (err: unknown): HealthFacts["queue"] => ({ ok: false, error: describe(err) }),
        ),
        // If the database is down, the database check already reports it; treat the heartbeat as unknown.
        repository.getLastHeartbeat().catch(() => null),
      ]);
      return assessHealth({ checkedAt: now(), database, queue, lastHeartbeatAt });
    },

    async recordHeartbeat(): Promise<void> {
      await repository.saveHeartbeat(now());
    },
  };
}

export type SystemService = ReturnType<typeof createSystemService>;

function describe(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
