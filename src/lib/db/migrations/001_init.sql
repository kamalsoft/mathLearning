-- 001_init: accounts, sessions, rate limits, learner state, attempts, session logs, import bookkeeping.
-- schema_migrations is created by the runner (migrate.ts) before any migration, so it is not here.
-- Timestamps: ISO-8601 UTC TEXT. Booleans: INTEGER 0/1. Enums: CHECK lists, except skills and error_tags (lookup tables).

CREATE TABLE groups (
  name TEXT PRIMARY KEY COLLATE NOCASE CHECK (length(name) BETWEEN 1 AND 40)
);

CREATE TABLE users (
  id              TEXT PRIMARY KEY CHECK (length(id) = 36),
  email           TEXT NOT NULL UNIQUE COLLATE NOCASE
                  CHECK (email COLLATE BINARY = lower(email) COLLATE BINARY AND length(email) BETWEEN 3 AND 254),
  name            TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  password_hash   TEXT NOT NULL,
  role            TEXT NOT NULL CHECK (role IN ('admin','learner')),
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  group_name      TEXT REFERENCES groups(name) ON UPDATE CASCADE ON DELETE SET NULL,
  is_demo         INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  age_band        TEXT NOT NULL CHECK (age_band IN ('under-13','13-17','18-24','25-44','45+')),
  study_level     TEXT NOT NULL CHECK (study_level IN ('school','college','professional','self-taught','other')),
  goal            TEXT NOT NULL CHECK (length(goal) <= 200),
  daily_minutes   INTEGER NOT NULL CHECK (daily_minutes BETWEEN 1 AND 240),
  timezone        TEXT NOT NULL CHECK (length(timezone) <= 64),
  reminders       INTEGER NOT NULL DEFAULT 0 CHECK (reminders IN (0,1)),
  created_at      TEXT NOT NULL,
  last_sign_in_at TEXT
);
CREATE UNIQUE INDEX users_one_demo ON users(is_demo) WHERE is_demo = 1;
CREATE INDEX users_status_created ON users(status, created_at);
CREATE INDEX users_group ON users(group_name);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expires ON sessions(expires_at);

-- one row per failed sign-in; the trigger keeps only the 15-minute window
CREATE TABLE rate_limits (
  id        INTEGER PRIMARY KEY,
  key       TEXT NOT NULL CHECK (length(key) BETWEEN 1 AND 254),
  failed_at INTEGER NOT NULL
);
CREATE INDEX rate_limits_key_time ON rate_limits(key, failed_at);
CREATE TRIGGER rate_limits_prune AFTER INSERT ON rate_limits BEGIN
  DELETE FROM rate_limits WHERE failed_at < NEW.failed_at - 900000;
END;

CREATE TABLE skills (
  id               TEXT PRIMARY KEY,
  stage            INTEGER NOT NULL CHECK (stage BETWEEN 1 AND 5),
  default_position INTEGER NOT NULL CHECK (default_position >= 0)
);
CREATE TABLE error_tags (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64)
);

CREATE TABLE learner_state (
  user_id               TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  schema_version        INTEGER NOT NULL DEFAULT 2 CHECK (schema_version = 2),
  started_on            TEXT NOT NULL CHECK (started_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  active_skill_id       TEXT NOT NULL REFERENCES skills(id),
  zero_hint_streak      INTEGER NOT NULL DEFAULT 0 CHECK (zero_hint_streak >= 0),
  best_zero_hint_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_zero_hint_streak >= zero_hint_streak),
  updated_at            TEXT NOT NULL
);

-- one row per (user, skill) in the state's skills map or unlocked list
CREATE TABLE skill_progress (
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_id          TEXT NOT NULL REFERENCES skills(id),
  unlocked          INTEGER NOT NULL DEFAULT 0 CHECK (unlocked IN (0,1)),
  in_skill_map      INTEGER NOT NULL DEFAULT 1 CHECK (in_skill_map IN (0,1)),  -- 0: unlocked with no entry in the skills map
  attempts          INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  correct           INTEGER NOT NULL DEFAULT 0 CHECK (correct >= 0 AND correct <= attempts),
  box               INTEGER NOT NULL DEFAULT 1 CHECK (box BETWEEN 1 AND 5),
  due_at            TEXT,
  last_practiced_at TEXT,
  mod9_checks       INTEGER NOT NULL DEFAULT 0 CHECK (mod9_checks >= 0),
  PRIMARY KEY (user_id, skill_id)
);
CREATE INDEX skill_progress_due ON skill_progress(user_id, due_at);

-- last20 as rows, trimmed to 50 per user and skill
CREATE TABLE skill_history (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id  TEXT NOT NULL,
  skill_id TEXT NOT NULL,
  correct  INTEGER NOT NULL CHECK (correct IN (0,1)),
  FOREIGN KEY (user_id, skill_id) REFERENCES skill_progress(user_id, skill_id) ON DELETE CASCADE
);
CREATE INDEX skill_history_window ON skill_history(user_id, skill_id, id);
CREATE TRIGGER skill_history_cap AFTER INSERT ON skill_history BEGIN
  DELETE FROM skill_history WHERE user_id = NEW.user_id AND skill_id = NEW.skill_id
    AND id NOT IN (SELECT id FROM skill_history WHERE user_id = NEW.user_id AND skill_id = NEW.skill_id
                   ORDER BY id DESC LIMIT 50);
END;

-- recentLatencyMs, trimmed to 50 per user
CREATE TABLE latency_samples (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  latency_ms INTEGER NOT NULL CHECK (latency_ms >= 0)
);
CREATE INDEX latency_user ON latency_samples(user_id, id);
CREATE TRIGGER latency_cap AFTER INSERT ON latency_samples BEGIN
  DELETE FROM latency_samples WHERE user_id = NEW.user_id
    AND id NOT IN (SELECT id FROM latency_samples WHERE user_id = NEW.user_id ORDER BY id DESC LIMIT 50);
END;

-- openErrorTags counts
CREATE TABLE learner_error_counts (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  error_tag_id TEXT NOT NULL REFERENCES error_tags(id),
  count        INTEGER NOT NULL CHECK (count >= 0),
  PRIMARY KEY (user_id, error_tag_id)
);

-- quiz attempts (AttemptSummary), capped at 200 per user. results_json and resolved_tags_json hold the
-- per-item detail and the resolved list: opaque to queries, so they are not normalised.
CREATE TABLE attempts (
  id                 TEXT PRIMARY KEY,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at                 TEXT NOT NULL,
  items              INTEGER NOT NULL CHECK (items >= 1),
  accuracy           REAL NOT NULL CHECK (accuracy BETWEEN 0 AND 1),
  median_sec         REAL NOT NULL CHECK (median_sec >= 0),
  delta_accuracy     REAL CHECK (delta_accuracy IS NULL OR delta_accuracy BETWEEN -1 AND 1),
  delta_median_sec   REAL,
  resolved_tags_json TEXT NOT NULL CHECK (json_valid(resolved_tags_json)),
  results_json       TEXT NOT NULL CHECK (json_valid(results_json))
);
CREATE INDEX attempts_user_time ON attempts(user_id, at DESC);
CREATE TABLE attempt_error_tags (
  attempt_id   TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  error_tag_id TEXT NOT NULL REFERENCES error_tags(id),
  PRIMARY KEY (attempt_id, error_tag_id)
);
CREATE TRIGGER attempts_cap AFTER INSERT ON attempts BEGIN
  DELETE FROM attempts WHERE user_id = NEW.user_id AND id NOT IN
    (SELECT id FROM attempts WHERE user_id = NEW.user_id ORDER BY at DESC, id DESC LIMIT 200);
END;

-- drill entries. source_key = sha256 of the canonical source entry, so re-imports do not duplicate.
CREATE TABLE session_logs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at           TEXT NOT NULL,
  skill_id     TEXT NOT NULL REFERENCES skills(id),
  correct      INTEGER NOT NULL CHECK (correct IN (0,1)),
  latency_ms   INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  error_tag_id TEXT REFERENCES error_tags(id),
  hints_used   INTEGER CHECK (hints_used IS NULL OR hints_used >= 0),
  source_key   TEXT UNIQUE
);
CREATE INDEX session_logs_user_time ON session_logs(user_id, at DESC);
CREATE TRIGGER session_logs_cap AFTER INSERT ON session_logs BEGIN
  DELETE FROM session_logs WHERE user_id = NEW.user_id AND id NOT IN
    (SELECT id FROM session_logs WHERE user_id = NEW.user_id ORDER BY at DESC, id DESC LIMIT 500);
END;

-- import bookkeeping (importJson.ts): one row per source file content
CREATE TABLE import_runs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  source_file   TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  imported_at   TEXT NOT NULL,
  row_counts    TEXT NOT NULL CHECK (json_valid(row_counts)),
  UNIQUE (source_file, source_sha256)
);

-- seed: skill order and stages as in skills.ts (SKILL_ORDER, SKILL_STAGE)
INSERT INTO skills (id, stage, default_position) VALUES
  ('x2', 1, 0), ('x11', 1, 1), ('x12', 1, 2), ('x5', 1, 3), ('x6', 1, 4),
  ('x7', 1, 5), ('x9', 1, 6), ('x8', 1, 7), ('x4', 1, 8), ('x3', 1, 9),
  ('eleven_add', 2, 10), ('mod9', 2, 11),
  ('ut_2x2', 3, 12), ('ut_3x2', 3, 13), ('ut_4x3', 3, 14),
  ('div_1digit', 4, 15), ('square', 4, 16),
  ('x25', 5, 17), ('x125', 5, 18), ('complement', 5, 19);

INSERT INTO error_tags (id) VALUES
  ('missed_odd_plus_5'), ('halving_remainder_error'), ('wrong_rule_formula'),
  ('neighbor_misalignment'), ('ut_pair_window_error'), ('digit_sum_mismatch');
