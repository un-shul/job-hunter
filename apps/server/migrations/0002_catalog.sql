-- Phase 1: the company registry and the job catalog.
-- Every table uses integer identity keys. The pg driver returns bigint as a string, and one user won't need 2^31 rows.

-- Registry: companies we track, and the ATS boards they post on. ----------------------------------

CREATE TABLE company (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name            text NOT NULL,
  -- Registry key, from core's normalizeCompanyName: lower case, punctuation and legal suffixes removed.
  normalized_name text NOT NULL UNIQUE,
  aliases         text[] NOT NULL DEFAULT '{}',
  domains         text[] NOT NULL DEFAULT '{}',
  careers_url     text,
  -- How the company entered the seed list. Null for companies added later.
  segment         text CHECK (segment IN ('indian', 'mnc_india', 'remote_first')),
  priority        text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'high')),
  excluded        boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX company_normalized_name_trgm ON company USING gin (normalized_name gin_trgm_ops);

-- A detected board, including providers we can't poll yet (Workday, SmartRecruiters, ...).
-- A board without a source_target row is a known blind spot, so the coverage report gets it for free.
CREATE TABLE ats_board (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id    integer NOT NULL REFERENCES company (id) ON DELETE CASCADE,
  provider      text NOT NULL,
  board_key     text NOT NULL,
  region        text NOT NULL DEFAULT 'global' CHECK (region IN ('global', 'eu')),
  detected_from text,
  detected_at   timestamptz NOT NULL DEFAULT now(),
  verified_at   timestamptz,
  health        text NOT NULL DEFAULT 'unknown' CHECK (health IN ('unknown', 'ok', 'gone', 'blocked')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, board_key, region)
);
CREATE INDEX ats_board_company ON ats_board (company_id);

-- Catalog: what we poll, each run, and what came back. ------------------------------------------

-- One pollable thing: an ATS board, or a saved query on a feed or aggregator.
CREATE TABLE source_target (
  id                   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  connector_id         text NOT NULL,
  ats_board_id         integer REFERENCES ats_board (id) ON DELETE CASCADE,
  -- Validated by the connector's configSchema before it's written.
  config               jsonb NOT NULL,
  label                text NOT NULL,
  interval_minutes     integer NOT NULL CHECK (interval_minutes > 0),
  enabled              boolean NOT NULL DEFAULT true,
  health               text NOT NULL DEFAULT 'unknown' CHECK (health IN ('unknown', 'ok', 'failing', 'blocked')),
  next_run_at          timestamptz NOT NULL DEFAULT now(),
  last_run_at          timestamptz,
  last_ok_at           timestamptz,
  last_error           text,
  consecutive_failures integer NOT NULL DEFAULT 0,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (connector_id, config)
);
CREATE INDEX source_target_due ON source_target (next_run_at) WHERE enabled;

CREATE TABLE ingestion_run (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_target_id integer NOT NULL REFERENCES source_target (id) ON DELETE CASCADE,
  started_at       timestamptz NOT NULL DEFAULT now(),
  finished_at      timestamptz,
  status           text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'succeeded', 'failed', 'blocked')),
  pages            integer NOT NULL DEFAULT 0,
  records_seen     integer NOT NULL DEFAULT 0,
  records_changed  integer NOT NULL DEFAULT 0,
  jobs_new         integer NOT NULL DEFAULT 0,
  jobs_closed      integer NOT NULL DEFAULT 0,
  error            text
);
CREATE INDEX ingestion_run_target_started ON ingestion_run (source_target_id, started_at DESC);

-- A source's payload, stored verbatim, one row per distinct version, so normalization can be re-run over history.
CREATE TABLE raw_job_record (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_target_id integer NOT NULL REFERENCES source_target (id) ON DELETE CASCADE,
  external_id      text NOT NULL,
  content_hash     text NOT NULL,
  payload          jsonb NOT NULL,
  fetched_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_target_id, external_id, content_hash)
);

-- The canonical job: one row per real-world posting, however many sources list it.
CREATE TABLE job_posting (
  id                 integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Null when the employer isn't in the registry yet (for example a lead from a feed).
  company_id         integer REFERENCES company (id) ON DELETE SET NULL,
  company_name       text NOT NULL,
  title              text NOT NULL,
  normalized_title   text NOT NULL,
  description_html   text, -- sanitized at ingest (ADR 0007)
  description_text   text,
  locations          jsonb NOT NULL DEFAULT '[]'::jsonb,
  workplace_type     text CHECK (workplace_type IN ('onsite', 'hybrid', 'remote')),
  remote_eligibility jsonb,
  employment_type    text CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'internship', 'temporary')),
  compensation       jsonb,
  -- Does the job fit "India, or remote open to India"? Computed in core. 'unknown' is never filtered out (ADR 0004).
  location_fit       text NOT NULL DEFAULT 'unknown'
                     CHECK (location_fit IN ('india', 'remote_india', 'unknown', 'mismatch')),
  posted_at          timestamptz,
  apply_url          text NOT NULL,
  canonical_url      text,
  -- The employer's own ATS identity, when known: the strongest deduplication key.
  ats_provider       text,
  ats_board_key      text,
  ats_job_id         text,
  is_lead            boolean NOT NULL DEFAULT false,
  status             text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  content_hash       text NOT NULL,
  first_seen_at      timestamptz NOT NULL DEFAULT now(),
  last_seen_at       timestamptz NOT NULL DEFAULT now(),
  closed_at          timestamptz,
  search_tsv         tsvector GENERATED ALWAYS AS (
                       setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
                       setweight(to_tsvector('english', coalesce(company_name, '')), 'B') ||
                       setweight(to_tsvector('english', coalesce(description_text, '')), 'C')
                     ) STORED,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  -- NULLs are distinct, so leads without an ATS identity never collide here.
  CONSTRAINT job_posting_ats_identity UNIQUE (ats_provider, ats_board_key, ats_job_id),
  CONSTRAINT job_posting_ats_identity_complete CHECK (
    (ats_provider IS NULL AND ats_board_key IS NULL AND ats_job_id IS NULL) OR
    (ats_provider IS NOT NULL AND ats_board_key IS NOT NULL AND ats_job_id IS NOT NULL)
  )
);
CREATE UNIQUE INDEX job_posting_canonical_url ON job_posting (canonical_url) WHERE canonical_url IS NOT NULL;
CREATE INDEX job_posting_search ON job_posting USING gin (search_tsv);
CREATE INDEX job_posting_title_trgm ON job_posting USING gin (normalized_title gin_trgm_ops);
CREATE INDEX job_posting_open_new ON job_posting (first_seen_at DESC) WHERE status = 'open';
CREATE INDEX job_posting_company ON job_posting (company_id);

-- One source's listing of a posting. Tracks presence per run (for closure) and the source's terms (attribution, apply link).
CREATE TABLE job_posting_source (
  id                integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job_posting_id    integer NOT NULL REFERENCES job_posting (id) ON DELETE CASCADE,
  source_target_id  integer NOT NULL REFERENCES source_target (id) ON DELETE CASCADE,
  external_id       text NOT NULL,
  raw_job_record_id integer NOT NULL REFERENCES raw_job_record (id),
  match_method      text NOT NULL CHECK (match_method IN ('ats_identity', 'canonical_url', 'source_record')),
  source_url        text,
  apply_via         text NOT NULL CHECK (apply_via IN ('employer', 'source_link')),
  attribution       jsonb,
  first_seen_at     timestamptz NOT NULL DEFAULT now(),
  last_seen_at      timestamptz NOT NULL DEFAULT now(),
  -- Successful runs in a row that didn't list it. Two means the source no longer lists it.
  missed_runs       integer NOT NULL DEFAULT 0,
  removed_at        timestamptz,
  UNIQUE (source_target_id, external_id)
);
CREATE INDEX job_posting_source_posting ON job_posting_source (job_posting_id);
