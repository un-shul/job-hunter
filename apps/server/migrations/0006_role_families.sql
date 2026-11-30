-- Finer role families (Phase 2.2, ADR 0010). The old values ('software', 'adjacent') no longer exist,
-- so every row is reset here and re-tagged from stored data on the next start-up (tag_rules_version 0).
ALTER TABLE job_posting DROP CONSTRAINT job_posting_role_family_check;
UPDATE job_posting SET role_family = 'unclear', tag_rules_version = 0;
ALTER TABLE job_posting ALTER COLUMN role_family SET DEFAULT 'unclear';
ALTER TABLE job_posting ADD CONSTRAINT job_posting_role_family_check CHECK (role_family IN (
  'general', 'backend', 'frontend', 'fullstack', 'data_ml', 'unclear',
  'mobile', 'devops', 'qa', 'systems', 'security', 'solutions', 'other'
));
