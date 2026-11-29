import type { ColumnType } from "kysely";

/**
 * Kysely table types. They mirror apps/server/migrations/*.sql by hand:
 * when you add a migration, update this file in the same change.
 */
export interface Database {
  system_status: SystemStatusTable;
}

export interface SystemStatusTable {
  key: string;
  value: ColumnType<Record<string, unknown>, Record<string, unknown> | undefined, Record<string, unknown>>;
  updated_at: ColumnType<Date, Date | undefined, Date>;
}
