-- Level and role tags (Phase 2.1), computed by @jobhunter/core (catalog/tags.ts) at ingest.
-- tag_rules_version records which version of the rules made a row's tags. On start-up the app re-tags
-- every row made by an older version, from the stored title and description, so a rule change never
-- needs a re-fetch. Existing rows start at version 0 and are tagged on the first start after this migration.
ALTER TABLE job_posting
  ADD COLUMN level_fit text NOT NULL DEFAULT 'unstated'
    CONSTRAINT job_posting_level_fit_check CHECK (level_fit IN ('fits', 'stretch', 'unstated', 'senior', 'intern')),
  ADD COLUMN level_reason text NOT NULL DEFAULT '',
  ADD COLUMN role_family text NOT NULL DEFAULT 'software'
    CONSTRAINT job_posting_role_family_check CHECK (role_family IN ('software', 'adjacent', 'other')),
  ADD COLUMN tag_rules_version integer NOT NULL DEFAULT 0;
