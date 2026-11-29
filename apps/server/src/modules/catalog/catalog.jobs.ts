import { z } from "zod";
import type { Logger } from "../../platform/logger";
import type { Queue } from "../../platform/queue";
import type { CatalogService } from "./catalog.service";

export const DISPATCH_QUEUE = "catalog.dispatch";
export const POLL_QUEUE = "catalog.poll";

const PollJob = z.object({ targetId: z.number().int().positive() });

/**
 * Scheduling (architecture §9):
 * - Every 5 minutes (and once at start-up, to catch up after sleep), the dispatcher makes sure every
 *   verified board has a target, then enqueues the targets that are due.
 * - "exclusive" queues with a per-target singleton key: one poll per target can be queued or running.
 * - No queue-level retries. A failed run already schedules its own next attempt (backoff, or a day if blocked).
 */
export async function registerCatalogJobs(queue: Queue, service: CatalogService, log: Logger): Promise<void> {
  await queue.createQueue(DISPATCH_QUEUE, { policy: "exclusive", retryLimit: 0 });
  await queue.createQueue(POLL_QUEUE, { policy: "exclusive", retryLimit: 0 });
  await queue.schedule(DISPATCH_QUEUE, "*/5 * * * *");

  await queue.work(DISPATCH_QUEUE, async () => {
    await service.ensureTargets();
    for (const targetId of await service.dueTargetIds()) {
      await queue.send(POLL_QUEUE, { targetId }, { singletonKey: `target:${targetId}` });
    }
  });

  await queue.work(POLL_QUEUE, { localConcurrency: 3 }, async ([job]) => {
    if (!job) return;
    const { targetId } = PollJob.parse(job.data);
    try {
      await service.runTarget(targetId);
    } catch (err) {
      log.error({ err, targetId }, "poll crashed"); // already recorded on the run and target
      throw err;
    }
  });

  await queue.send(DISPATCH_QUEUE);
}
