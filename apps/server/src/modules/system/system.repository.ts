import { sql } from "kysely";
import type { Db } from "../../platform/db/database";

const HEARTBEAT_KEY = "worker.heartbeat";

export function createSystemRepository(db: Db) {
  return {
    /** Round-trip time of a trivial query, in milliseconds. */
    async ping(): Promise<number> {
      const started = performance.now();
      await sql`SELECT 1`.execute(db);
      return performance.now() - started;
    },

    async getLastHeartbeat(): Promise<Date | null> {
      const row = await db
        .selectFrom("system_status")
        .select("updated_at")
        .where("key", "=", HEARTBEAT_KEY)
        .executeTakeFirst();
      return row?.updated_at ?? null;
    },

    async saveHeartbeat(at: Date): Promise<void> {
      await db
        .insertInto("system_status")
        .values({ key: HEARTBEAT_KEY, updated_at: at })
        .onConflict((oc) => oc.column("key").doUpdateSet({ updated_at: at }))
        .execute();
    },
  };
}

export type SystemRepository = ReturnType<typeof createSystemRepository>;
