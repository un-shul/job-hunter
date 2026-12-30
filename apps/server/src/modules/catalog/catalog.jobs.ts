import { z } from "zod";
import type { Logger } from "../../platform/logger";
import type { Queue } from "../../platform/queue";
import type { CatalogService } from "./catalog.service";

export const DISPATCH_QUEUE = "catalog.dispatch";
export const POLL_QUEUE = "catalog.poll";
export const EXPIRE_QUEUE = "catalog.expire";

const PollJob = z.object({ targetId: z.number().int().positive() });

/**
 * Scheduling (architecture §9):
 * - Every 5 minutes (and once at start-up, to catch up after sleep), the dispatcher makes sure every
 *   verified board has a target, then enqueues the targets that are due.
 * - "exclusive" queues with a per-target singleton key: one poll per target can be queued or running.
 * - No queue-level retries. A failed run already schedules its own next attempt (backoff, or a day if blocked).
 * - Hourly (and at start-up), expired postings are purged or closed according to each source's terms.
 *   Hourly rather than nightly, because a laptop asleep at 3 a.m. would otherwise never run it.
 */
/** Queues a poll for every due target (one per target at a time). Also what "Check now" calls. */
export async function dispatchDue(queue: Queue, service: CatalogService): Promise<void> {
  await service.ensureTargets();
  for (const targetId of await service.dueTargetIds()) {
    await queue.send(POLL_QUEUE, { targetId }, { singletonKey: `target:${targetId}` });
  }
}

export async function registerCatalogJobs(queue: Queue, service: CatalogService, log: Logger): Promise<void> {
  await queue.createQueue(DISPATCH_QUEUE, { policy: "exclusive", retryLimit: 0 });
  await queue.createQueue(POLL_QUEUE, { policy: "exclusive", retryLimit: 0 });
  await queue.createQueue(EXPIRE_QUEUE, { policy: "exclusive", retryLimit: 0 });
  await queue.schedule(DISPATCH_QUEUE, "*/5 * * * *");
  await queue.schedule(EXPIRE_QUEUE, "17 * * * *");

  await queue.work(EXPIRE_QUEUE, async () => {
    await service.expire();
  });

  await queue.work(DISPATCH_QUEUE, () => dispatchDue(queue, service));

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
  await queue.send(EXPIRE_QUEUE);
}
