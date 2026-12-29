-- identity_db, after 20261226-identity-sessions.sql
CREATE TABLE IF NOT EXISTS login_sessions (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    version integer NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked boolean NOT NULL DEFAULT false,
    refresh_hash varchar(64) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_expiry ON login_sessions(expires_at);
CREATE TABLE IF NOT EXISTS used_refresh_tokens (
    session_id uuid NOT NULL REFERENCES login_sessions(id) ON DELETE CASCADE,
    token_hash varchar(64) NOT NULL,
    PRIMARY KEY (session_id,token_hash)
);
