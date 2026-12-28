-- 008_account_status: adds 'paused' and 'disabled' to users.status. SQLite cannot alter a CHECK, so users is rebuilt
-- (the standard 12-step procedure). Every row is copied, the users indexes are recreated, and there are no triggers on users.
-- runner: foreign_keys=off
-- Why this is safe: the runner turns foreign keys off before the transaction, so DROP TABLE users removes nothing from the
-- child tables (sessions, learner rows, attempts, assignments, identities, messages). The child FKs still name "users", which
-- is the table the rename produces. The runner runs foreign_key_check before commit, so a violation rolls the whole rebuild back.

CREATE TABLE users_new (
  id              TEXT PRIMARY KEY CHECK (length(id) = 36),
  email           TEXT NOT NULL UNIQUE COLLATE NOCASE
                  CHECK (email COLLATE BINARY = lower(email) COLLATE BINARY AND length(email) BETWEEN 3 AND 254),
  name            TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  password_hash   TEXT NOT NULL,
  role            TEXT NOT NULL CHECK (role IN ('admin','learner')),
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','paused','disabled')),
  group_name      TEXT REFERENCES groups(name) ON UPDATE CASCADE ON DELETE SET NULL,
  is_demo         INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  age_band        TEXT NOT NULL CHECK (age_band IN ('under-13','13-17','18-24','25-44','45+')),
  study_level     TEXT NOT NULL CHECK (study_level IN ('school','college','professional','self-taught','other')),
  goal            TEXT NOT NULL CHECK (length(goal) <= 200),
  daily_minutes   INTEGER NOT NULL CHECK (daily_minutes BETWEEN 1 AND 240),
  timezone        TEXT NOT NULL CHECK (length(timezone) <= 64),
  reminders       INTEGER NOT NULL DEFAULT 0 CHECK (reminders IN (0,1)),
  created_at      TEXT NOT NULL,
  last_sign_in_at TEXT,
  social_only     INTEGER NOT NULL DEFAULT 0 CHECK (social_only IN (0,1)),
  theme           TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light','dark','system'))
);

INSERT INTO users_new (id, email, name, password_hash, role, status, group_name, is_demo, age_band, study_level, goal,
                       daily_minutes, timezone, reminders, created_at, last_sign_in_at, social_only, theme)
  SELECT id, email, name, password_hash, role, status, group_name, is_demo, age_band, study_level, goal,
         daily_minutes, timezone, reminders, created_at, last_sign_in_at, social_only, theme
  FROM users;

DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

-- the three indexes the old users table carried (users_one_demo was dropped in 006)
CREATE INDEX users_status_created ON users(status, created_at);
CREATE INDEX users_group ON users(group_name);
CREATE INDEX users_demo_created ON users(is_demo, created_at) WHERE is_demo = 1;
