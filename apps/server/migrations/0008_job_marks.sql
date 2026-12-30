-- Your marks on jobs: applied or hidden. Kept apart from the catalog, so polling never overwrites them.
-- A job you applied to is never deleted for age (see catalog.repository deleteOldPostings); a hidden one is.
CREATE TABLE job_mark (
  job_posting_id integer PRIMARY KEY REFERENCES job_posting (id) ON DELETE CASCADE,
  state          text NOT NULL CHECK (state IN ('applied', 'hidden')),
  marked_at      timestamptz NOT NULL
);
CREATE INDEX job_mark_state ON job_mark (state);
