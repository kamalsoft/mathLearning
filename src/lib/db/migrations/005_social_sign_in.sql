-- 005_social_sign_in: OAuth identities and the social-only flag. Forward-only; no table rebuild.
-- Social-only accounts keep password_hash NOT NULL with a random hash nobody holds: it never verifies, and
-- social_only = 1 makes password sign-in refuse the account before any hash check.
ALTER TABLE users ADD COLUMN social_only INTEGER NOT NULL DEFAULT 0 CHECK (social_only IN (0,1));

-- one row per linked provider account; (provider, provider_user_id) is unique across all users
CREATE TABLE user_identities (
  provider         TEXT NOT NULL CHECK (provider IN ('google','github')),
  provider_user_id TEXT NOT NULL CHECK (length(provider_user_id) BETWEEN 1 AND 255),
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (provider, provider_user_id)
);
CREATE INDEX user_identities_user ON user_identities(user_id);
