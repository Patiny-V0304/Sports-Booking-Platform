-- identity_db
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_code_hash varchar(255),
                  ADD COLUMN IF NOT EXISTS reset_requested_at timestamp with time zone,
                  ADD COLUMN IF NOT EXISTS reset_attempts integer NOT NULL DEFAULT 0;
