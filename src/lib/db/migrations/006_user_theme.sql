-- 006_user_theme: the account's Light / Dark / System choice. Forward-only; existing rows get 'system' from the default.
ALTER TABLE users ADD COLUMN theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light','dark','system'));

-- Demo accounts: 001 made users_one_demo UNIQUE on is_demo, which allowed only one demo account and broke per-visitor demos.
-- Replace it with a plain index for the 24-hour demo cleanup (oldest demo accounts first).
DROP INDEX IF EXISTS users_one_demo;
CREATE INDEX users_demo_created ON users(is_demo, created_at) WHERE is_demo = 1;
