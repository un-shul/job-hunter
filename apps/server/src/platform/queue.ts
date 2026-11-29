import { PgBoss } from "pg-boss";
import type { Logger } from "./logger";

export type Queue = PgBoss;

/** Starts pg-boss, which creates and migrates its own `pgboss` schema on first run (ADR 0002). */
export async function startQueue(options: { connectionString: string; log: Logger }): Promise<Queue> {
  const boss = new PgBoss({
    connectionString: options.connectionString,
    max: 4,
    application_name: "jobhunter-queue",
  });
  // pg-boss emits errors from its background loops. An unhandled 'error' event would crash the process.
  boss.on("error", (err) => options.log.error({ err }, "queue error"));
  await boss.start();
  return boss;
}

/** Health probe: resolves when pg-boss can reach its schema, and rejects with a reason otherwise. */
export async function probeQueue(boss: Queue): Promise<void> {
  if (!(await boss.isInstalled())) {
    throw new Error("pg-boss schema is not installed");
  }
}
