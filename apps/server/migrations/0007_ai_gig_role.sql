-- AI-training gigs get their own role family (rules version 3). Rows are re-tagged on the next start-up.
ALTER TABLE job_posting DROP CONSTRAINT job_posting_role_family_check;
ALTER TABLE job_posting ADD CONSTRAINT job_posting_role_family_check CHECK (role_family IN (
  'general', 'backend', 'frontend', 'fullstack', 'data_ml', 'unclear',
  'mobile', 'devops', 'qa', 'systems', 'security', 'solutions', 'ai_gig', 'other'
));
