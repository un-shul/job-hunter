-- When a source says a listing ends (Himalayas' expiryDate). Sources with purgeOnExpiry require removal after it.
ALTER TABLE job_posting ADD COLUMN expires_at timestamptz;
CREATE INDEX job_posting_expires ON job_posting (expires_at) WHERE expires_at IS NOT NULL;
