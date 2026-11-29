-- Trigram similarity, used from Phase 1 for fuzzy matching of companies and job titles.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Small key/value table for process-level status, such as the worker heartbeat.
CREATE TABLE system_status (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
