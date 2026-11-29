import type { Queue } from "../../platform/queue";
import type { SystemService } from "./system.service";

export const HEARTBEAT_QUEUE = "system.heartbeat";

/**
 * The heartbeat proves, end to end, that the scheduler and the workers are running:
 * cron (pg-boss) -> queue -> worker -> service -> repository -> database -> /api/health.
 */
export async function registerSystemJobs(queue: Queue, service: SystemService): Promise<void> {
  await queue.createQueue(HEARTBEAT_QUEUE); // idempotent
  await queue.schedule(HEARTBEAT_QUEUE, "* * * * *");
  await queue.work(HEARTBEAT_QUEUE, async () => {
    await service.recordHeartbeat();
  });
  // Beat once at start-up, so health is accurate without waiting for the next whole minute.
  await queue.send(HEARTBEAT_QUEUE);
}
