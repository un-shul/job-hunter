import type { ColumnType, Generated, JSONColumnType } from "kysely";

/**
 * Kysely table types. They mirror apps/server/migrations/*.sql by hand:
 * when you add a migration, update this file in the same change.
 *
 * jsonb columns that may hold arrays use JSONColumnType (insert and update take a JSON *string*):
 * the pg driver would otherwise turn JS arrays into Postgres arrays, which jsonb rejects.
 */
export interface Database {
  system_status: SystemStatusTable;
  company: CompanyTable;
  ats_board: AtsBoardTable;
  source_target: SourceTargetTable;
  ingestion_run: IngestionRunTable;
  raw_job_record: RawJobRecordTable;
  job_posting: JobPostingTable;
  job_posting_source: JobPostingSourceTable;
  ui_state: UiStateTable;
  job_mark: JobMarkTable;
}

/** Your marks on jobs (migration 0008). */
export interface JobMarkTable {
  job_posting_id: number;
  state: "applied" | "hidden";
  marked_at: Date;
}

export interface UiStateTable {
  key: string;
  value: JSONColumnType<Record<string, unknown>>;
  updated_at: ColumnType<Date, Date | undefined, Date>;
}

/** Timestamp with a database default: optional on insert. */
type CreatedAt = ColumnType<Date, Date | undefined, Date>;

export interface SystemStatusTable {
  key: string;
  value: ColumnType<Record<string, unknown>, Record<string, unknown> | undefined, Record<string, unknown>>;
  updated_at: CreatedAt;
}

export interface CompanyTable {
  id: Generated<number>;
  name: string;
  normalized_name: string;
  aliases: ColumnType<string[], string[] | undefined, string[]>;
  domains: ColumnType<string[], string[] | undefined, string[]>;
  careers_url: string | null;
  segment: "indian" | "mnc_india" | "remote_first" | null;
  priority: ColumnType<"normal" | "high", "normal" | "high" | undefined, "normal" | "high">;
  excluded: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: CreatedAt;
  updated_at: CreatedAt;
}

export interface AtsBoardTable {
  id: Generated<number>;
  company_id: number;
  provider: string;
  board_key: string;
  region: ColumnType<"global" | "eu", "global" | "eu" | undefined, "global" | "eu">;
  detected_from: string | null;
  detected_at: CreatedAt;
  verified_at: Date | null;
  health: ColumnType<BoardHealth, BoardHealth | undefined, BoardHealth>;
  created_at: CreatedAt;
  updated_at: CreatedAt;
}
export type BoardHealth = "unknown" | "ok" | "gone" | "blocked";

export interface SourceTargetTable {
  id: Generated<number>;
  connector_id: string;
  ats_board_id: number | null;
  config: JSONColumnType<Record<string, unknown>>;
  label: string;
  interval_minutes: number;
  enabled: ColumnType<boolean, boolean | undefined, boolean>;
  health: ColumnType<TargetHealth, TargetHealth | undefined, TargetHealth>;
  next_run_at: CreatedAt;
  last_run_at: Date | null;
  last_ok_at: Date | null;
  last_error: string | null;
  consecutive_failures: ColumnType<number, number | undefined, number>;
  created_at: CreatedAt;
  updated_at: CreatedAt;
}
export type TargetHealth = "unknown" | "ok" | "failing" | "blocked";

export interface IngestionRunTable {
  id: Generated<number>;
  source_target_id: number;
  started_at: CreatedAt;
  finished_at: Date | null;
  status: ColumnType<RunStatus, RunStatus | undefined, RunStatus>;
  pages: ColumnType<number, number | undefined, number>;
  records_seen: ColumnType<number, number | undefined, number>;
  records_changed: ColumnType<number, number | undefined, number>;
  jobs_new: ColumnType<number, number | undefined, number>;
  jobs_closed: ColumnType<number, number | undefined, number>;
  error: string | null;
}
export type RunStatus = "running" | "succeeded" | "failed" | "blocked";

export interface RawJobRecordTable {
  id: Generated<number>;
  source_target_id: number;
  external_id: string;
  content_hash: string;
  /** Any JSON value, verbatim from the source. Written as a JSON string. */
  payload: ColumnType<unknown, string, string>;
  fetched_at: CreatedAt;
}

export interface JobPostingTable {
  id: Generated<number>;
  company_id: number | null;
  company_name: string;
  title: string;
  normalized_title: string;
  description_html: string | null;
  description_text: string | null;
  locations: JSONColumnType<unknown[]>;
  workplace_type: "onsite" | "hybrid" | "remote" | null;
  remote_eligibility: JSONColumnType<Record<string, unknown> | null, string | null, string | null>;
  employment_type: "full_time" | "part_time" | "contract" | "internship" | "temporary" | null;
  compensation: JSONColumnType<Record<string, unknown> | null, string | null, string | null>;
  location_fit: ColumnType<LocationFit, LocationFit | undefined, LocationFit>;
  level_fit: ColumnType<LevelFit, LevelFit | undefined, LevelFit>;
  level_reason: ColumnType<string, string | undefined, string>;
  role_family: ColumnType<RoleFamily, RoleFamily | undefined, RoleFamily>;
  /** Which version of the tag rules (core JOB_TAG_RULES_VERSION) made level_fit, level_reason and role_family. */
  tag_rules_version: ColumnType<number, number | undefined, number>;
  posted_at: Date | null;
  expires_at: Date | null;
  apply_url: string;
  canonical_url: string | null;
  ats_provider: string | null;
  ats_board_key: string | null;
  ats_job_id: string | null;
  is_lead: ColumnType<boolean, boolean | undefined, boolean>;
  status: ColumnType<"open" | "closed", "open" | "closed" | undefined, "open" | "closed">;
  content_hash: string;
  first_seen_at: CreatedAt;
  last_seen_at: CreatedAt;
  closed_at: Date | null;
  /** Generated by Postgres. Never written. */
  search_tsv: ColumnType<string, never, never>;
  created_at: CreatedAt;
  updated_at: CreatedAt;
}
export type LocationFit = "india" | "remote_india" | "unknown" | "mismatch";
export type LevelFit = "fits" | "stretch" | "unstated" | "senior" | "intern";
export type RoleFamily =
  | "general"
  | "backend"
  | "frontend"
  | "fullstack"
  | "data_ml"
  | "unclear"
  | "mobile"
  | "devops"
  | "qa"
  | "systems"
  | "security"
  | "solutions"
  | "ai_gig"
  | "other";

export interface JobPostingSourceTable {
  id: Generated<number>;
  job_posting_id: number;
  source_target_id: number;
  external_id: string;
  raw_job_record_id: number;
  match_method: "ats_identity" | "canonical_url" | "source_record";
  source_url: string | null;
  apply_via: "employer" | "source_link";
  attribution: JSONColumnType<Record<string, unknown> | null, string | null, string | null>;
  first_seen_at: CreatedAt;
  last_seen_at: CreatedAt;
  missed_runs: ColumnType<number, number | undefined, number>;
  removed_at: Date | null;
}
