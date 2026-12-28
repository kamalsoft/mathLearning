# SQLite schema design — Mental Math Atelier

Status: implemented behind `MMA_STORE` (default `json`; cut-over not yet approved). Date: 2026-12-28. Scope: initial SQLite store; a fuller database comes later.
Source of shapes: `src/lib/auth/{userStore,sessions,rateLimit}.ts`, `src/lib/assignmentTypes.ts`,
`src/lib/assignmentStore.ts`, `src/lib/messageStore.ts`, `src/lib/rules.ts`, `src/lib/path.ts`,
`src/lib/skills.ts`, `src/core/types.ts`, `src/lib/validateState.ts`, `src/app/api/**`, `data/README.md`.
Some of these files are still changing (approvals, demo, path, messages). Fields listed in the request are
designed in; re-check once those land (see §9).

Single database file: `data/mma.sqlite` (plus `-wal`, `-shm`). Git-ignored. Contains password hashes.
Code: `src/lib/db/` (see `docs/architecture.md` §5a). Migrations 001–007 are the files `src/lib/db/migrations/001_init.sql` … `007_assignment_tracking.sql`. They are applied on first use of the SQLite store; `data/mma.sqlite` exists in this checkout. Migrations 005 and 006 are not described in §1 below; see `docs/architecture.md` §9 and `data/README.md`.

### Decisions applied (recorded defaults; SQLite is the current storage decision)
- D1 `better-sqlite3` 12.11.1 (native build OK on this Mac, SQLite 3.53.2). No `node:sqlite` fallback was needed.
- D2 JSON files kept after cut-over as a read-only archive. The importer never deletes or moves them.
- D3 `learning_path.skill_id UNIQUE`. `validatePath` already rejects a duplicate skill; the database enforces it too (tested).
- D4 `groups` is a table; users and messages reference it by foreign key.
- D5 Rollback is restore-from-backup only. No export tool yet.
- D6 14 backups kept (`BACKUPS_KEEP` in `migrate.ts`).
- D7 One writer process. Documented in `data/README.md` and `docs/architecture.md`.

### Deviations from the draft DDL (found while implementing; all additive)
- `schema_migrations` is created by the runner before any migration, not in 001.
- `skill_progress.in_skill_map`: a skill can be unlocked without an entry in the skills map; this flag keeps the round trip exact.
- `attempts.results_json` and `resolved_tags_json`: per-item detail and resolved tags (not queried), stored as JSON. `attempt_error_tags` keeps the occurring tags.
- `session_logs.hints_used` added (the JSON drill entry has it).
- `assignment_skills.position` added (the skill order inside an assignment).
- `teacher_review_items.note` allows an empty note (the JSON store allows it); upper bound 500 only.
- `dailyMinutes` CHECK stays 1–240 (legacy data); `parseProfile` still enforces 5–60 for new input.
- Session-log writes reject an unknown error tag (`StoreValidationError`, HTTP 422); the JSON store accepts any string.
- Constraint failures from SQLite in the state, attempt and log writes map to 422 (`guardConstraints`).

## 1. Tables

Conventions: ids are TEXT (UUID v4 for users, as `userDataDir` requires); timestamps are ISO-8601 UTC TEXT,
as in the JSON files; booleans are INTEGER 0/1 with CHECK. Skill and error-tag enums live in lookup tables
(`skills`, `error_tags`), not in CHECK lists: SQLite cannot alter a CHECK without rebuilding the table, but
an INSERT adds a skill.

### Migration 001_init

```sql
CREATE TABLE schema_migrations (
  version    INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  checksum   TEXT NOT NULL,                 -- sha256 of the migration SQL; a changed file fails the boot
  applied_at TEXT NOT NULL
);

CREATE TABLE groups (
  name TEXT PRIMARY KEY COLLATE NOCASE CHECK (length(name) BETWEEN 1 AND 40)   -- GROUP_MAX = 40
);

CREATE TABLE users (
  id              TEXT PRIMARY KEY CHECK (length(id) = 36),
  email           TEXT NOT NULL UNIQUE COLLATE NOCASE
                  CHECK (email COLLATE BINARY = lower(email) COLLATE BINARY AND length(email) BETWEEN 3 AND 254),  -- BINARY: the column's NOCASE would hide upper case; lower() is ASCII-only
  name            TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  password_hash   TEXT NOT NULL,            -- only table that holds it
  role            TEXT NOT NULL CHECK (role IN ('admin','learner')),
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  group_name      TEXT REFERENCES groups(name) ON UPDATE CASCADE ON DELETE SET NULL,
  is_demo         INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  age_band        TEXT NOT NULL CHECK (age_band IN ('under-13','13-17','18-24','25-44','45+')),
  study_level     TEXT NOT NULL CHECK (study_level IN ('school','college','professional','self-taught','other')),
  goal            TEXT NOT NULL,
  daily_minutes   INTEGER NOT NULL CHECK (daily_minutes BETWEEN 1 AND 240),  -- confirm vs parseProfile
  timezone        TEXT NOT NULL,
  reminders       INTEGER NOT NULL DEFAULT 0 CHECK (reminders IN (0,1)),
  created_at      TEXT NOT NULL,
  last_sign_in_at TEXT
);
-- demo accounts: plain index for the 24-hour cleanup (001 had a UNIQUE index here, dropped by 006)
CREATE INDEX users_demo_created ON users(is_demo, created_at) WHERE is_demo = 1;
-- pending-approval list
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

-- one row per failed sign-in; replaces the in-memory Map in rateLimit.ts
CREATE TABLE rate_limits (
  id        INTEGER PRIMARY KEY,
  key       TEXT NOT NULL CHECK (length(key) BETWEEN 1 AND 254),   -- lowercased email
  failed_at INTEGER NOT NULL                                       -- epoch ms
);
CREATE INDEX rate_limits_key_time ON rate_limits(key, failed_at);
CREATE TRIGGER rate_limits_prune AFTER INSERT ON rate_limits BEGIN
  DELETE FROM rate_limits WHERE failed_at < NEW.failed_at - 900000;      -- 15-minute window
END;

-- reference data, seeded here (values from SKILL_ORDER / SKILL_STAGE / ErrorTag)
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

-- normalised skill map: one row per (user, skill); replaces LearnerState.skills and unlocked[]
CREATE TABLE skill_progress (
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_id          TEXT NOT NULL REFERENCES skills(id),
  unlocked          INTEGER NOT NULL DEFAULT 0 CHECK (unlocked IN (0,1)),
  attempts          INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  correct           INTEGER NOT NULL DEFAULT 0 CHECK (correct >= 0 AND correct <= attempts),
  box               INTEGER NOT NULL DEFAULT 1 CHECK (box BETWEEN 1 AND 5),
  due_at            TEXT,
  last_practiced_at TEXT,
  mod9_checks       INTEGER NOT NULL DEFAULT 0 CHECK (mod9_checks >= 0),
  PRIMARY KEY (user_id, skill_id)
);
CREATE INDEX skill_progress_due ON skill_progress(user_id, due_at);

-- last20 as rows (rolling window, trimmed to 50 per user+skill by trigger)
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

-- recentLatencyMs: trimmed to 50 per user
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
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  error_tag_id TEXT NOT NULL REFERENCES error_tags(id),
  count       INTEGER NOT NULL CHECK (count >= 0),
  PRIMARY KEY (user_id, error_tag_id)
);

-- quiz attempts (AttemptSummary), capped at 200 per user by trigger
CREATE TABLE attempts (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at               TEXT NOT NULL,
  items            INTEGER NOT NULL CHECK (items >= 1),
  accuracy         REAL NOT NULL CHECK (accuracy BETWEEN 0 AND 1),         -- confirm scale in reportScoring.ts
  median_sec       REAL NOT NULL CHECK (median_sec >= 0),
  delta_accuracy   REAL CHECK (delta_accuracy IS NULL OR delta_accuracy BETWEEN -1 AND 1),
  delta_median_sec REAL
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

-- drill entries (session-logs.json). source_key = sha256 of the canonical source entry, for idempotent import.
CREATE TABLE session_logs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at           TEXT NOT NULL,
  skill_id     TEXT NOT NULL REFERENCES skills(id),
  correct      INTEGER NOT NULL CHECK (correct IN (0,1)),
  latency_ms   INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  error_tag_id TEXT REFERENCES error_tags(id),
  source_key   TEXT UNIQUE
);
CREATE INDEX session_logs_user_time ON session_logs(user_id, at DESC);
CREATE TRIGGER session_logs_cap AFTER INSERT ON session_logs BEGIN
  DELETE FROM session_logs WHERE user_id = NEW.user_id AND id NOT IN
    (SELECT id FROM session_logs WHERE user_id = NEW.user_id ORDER BY at DESC, id DESC LIMIT 500);
END;

-- import bookkeeping (see §5)
CREATE TABLE import_runs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  source_file TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  imported_at TEXT NOT NULL,
  row_counts  TEXT NOT NULL CHECK (json_valid(row_counts)),
  UNIQUE (source_file, source_sha256)
);
```

Seed (same migration, after the tables): 20 `skills` rows from `SKILL_ORDER` with `stage` from `SKILL_STAGE`
(x2,x11,x12,x5,x6,x7,x9,x8,x4,x3 → 1; eleven_add, mod9 → 2; ut_2x2, ut_3x2, ut_4x3 → 3; div_1digit, square → 4;
x25, x125, complement → 5; verify in `skills.ts`) and the 6 `error_tags`.

### Migration 002_rules_path

```sql
CREATE TABLE rules (
  stage                  INTEGER PRIMARY KEY CHECK (stage BETWEEN 1 AND 5),
  mastery_threshold      REAL NOT NULL CHECK (mastery_threshold BETWEEN 0.5 AND 1),
  mastery_window         INTEGER NOT NULL CHECK (mastery_window BETWEEN 5 AND 50),
  min_attempts_per_skill INTEGER NOT NULL CHECK (min_attempts_per_skill BETWEEN 1 AND 200),
  mod_nine_min_percent   INTEGER NOT NULL CHECK (mod_nine_min_percent BETWEEN 0 AND 100),
  max_open_error_tags    INTEGER NOT NULL CHECK (max_open_error_tags BETWEEN 0 AND 50),
  updated_at             TEXT NOT NULL,
  updated_by             TEXT REFERENCES users(id) ON DELETE SET NULL
);  -- seeded with DEFAULT_RULES for stages 1..5; global, not per user

CREATE TABLE learning_path (
  stage    INTEGER NOT NULL CHECK (stage BETWEEN 1 AND 5),
  position INTEGER NOT NULL CHECK (position >= 0),
  skill_id TEXT NOT NULL UNIQUE REFERENCES skills(id),   -- decision D3
  PRIMARY KEY (stage, position)
);  -- seeded from DEFAULT_PATH; PUT replaces all rows in one transaction
```

### Migration 003_assignments

```sql
CREATE TABLE assignments (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  level      INTEGER NOT NULL CHECK (level BETWEEN 1 AND 5),           -- confirm range
  seed       INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX assignments_user_time ON assignments(user_id, created_at DESC);

CREATE TABLE assignment_skills (
  assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  skill_id      TEXT NOT NULL REFERENCES skills(id),
  PRIMARY KEY (assignment_id, skill_id)
);

CREATE TABLE assignment_items (
  assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  n             INTEGER NOT NULL CHECK (n >= 1),
  skill_id      TEXT NOT NULL REFERENCES skills(id),
  spec_json     TEXT NOT NULL CHECK (json_valid(spec_json)),   -- DrillSpec: opaque generator params, never filtered
  prompt        TEXT NOT NULL,
  answer        TEXT NOT NULL,                                   -- never returned to learners
  PRIMARY KEY (assignment_id, n)
);

CREATE TABLE submissions (
  id                   TEXT PRIMARY KEY,
  assignment_id        TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  user_id              TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- owner; file route checks it
  submitted_at         TEXT NOT NULL,
  score                INTEGER NOT NULL CHECK (score >= 0),
  total                INTEGER NOT NULL CHECK (total >= 1 AND score <= total),
  percent              REAL NOT NULL CHECK (percent BETWEEN 0 AND 100),
  status               TEXT NOT NULL CHECK (status IN ('submitted','reviewed')),
  upload_file          TEXT UNIQUE,                 -- random name under data/uploads/, never sent to clients
  upload_mime          TEXT CHECK (upload_mime IN ('image/jpeg','image/png','application/pdf')),
  upload_bytes         INTEGER CHECK (upload_bytes IS NULL OR upload_bytes > 0),
  upload_original_name TEXT,
  CHECK ((upload_file IS NULL) = (upload_mime IS NULL) AND (upload_mime IS NULL) = (upload_bytes IS NULL))
);
CREATE INDEX submissions_assignment_time ON submissions(assignment_id, submitted_at DESC);
CREATE INDEX submissions_user_time ON submissions(user_id, submitted_at DESC);

CREATE TABLE submission_answers (
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  n             INTEGER NOT NULL CHECK (n >= 1),
  submitted     TEXT NOT NULL,
  expected      TEXT NOT NULL,                       -- learner responses never include it
  correct       INTEGER NOT NULL CHECK (correct IN (0,1)),
  skill_id      TEXT NOT NULL REFERENCES skills(id),
  error_tag_id  TEXT REFERENCES error_tags(id),
  PRIMARY KEY (submission_id, n)
);

CREATE TABLE teacher_reviews (
  submission_id TEXT PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
  reviewed_at   TEXT NOT NULL,
  reviewer_id   TEXT REFERENCES users(id) ON DELETE SET NULL,
  overall       TEXT NOT NULL CHECK (length(overall) <= 1000)
);  -- app sets submissions.status = 'reviewed' in the same transaction
CREATE TABLE teacher_review_items (
  submission_id TEXT NOT NULL REFERENCES teacher_reviews(submission_id) ON DELETE CASCADE,
  n             INTEGER NOT NULL CHECK (n >= 1),
  note          TEXT NOT NULL CHECK (length(note) BETWEEN 1 AND 500),
  PRIMARY KEY (submission_id, n)
);

-- upload files whose rows were deleted; the app unlinks them and deletes the tombstone
CREATE TABLE file_tombstones (
  upload_file TEXT PRIMARY KEY,
  deleted_at  TEXT NOT NULL
);
CREATE TRIGGER submissions_tombstone AFTER DELETE ON submissions WHEN OLD.upload_file IS NOT NULL BEGIN
  INSERT INTO file_tombstones(upload_file, deleted_at) VALUES (OLD.upload_file, strftime('%Y-%m-%dT%H:%M:%fZ','now'));
END;
CREATE TRIGGER submissions_cap AFTER INSERT ON submissions BEGIN
  DELETE FROM submissions WHERE assignment_id = NEW.assignment_id AND id NOT IN
    (SELECT id FROM submissions WHERE assignment_id = NEW.assignment_id ORDER BY submitted_at DESC, id DESC LIMIT 20);
END;
CREATE TRIGGER assignments_cap AFTER INSERT ON assignments BEGIN
  DELETE FROM assignments WHERE user_id = NEW.user_id AND id NOT IN
    (SELECT id FROM assignments WHERE user_id = NEW.user_id ORDER BY created_at DESC, id DESC LIMIT 50);
END;
```

### Migration 004_messages

```sql
CREATE TABLE messages (
  id             TEXT PRIMARY KEY,
  created_at     TEXT NOT NULL,
  title          TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  body           TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  audience       TEXT NOT NULL CHECK (audience IN ('all','group','user')),
  group_name     TEXT REFERENCES groups(name) ON UPDATE CASCADE ON DELETE RESTRICT,
  target_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  from_user_id   TEXT NOT NULL REFERENCES users(id),
  CHECK (
    (audience = 'all'   AND group_name IS NULL     AND target_user_id IS NULL) OR
    (audience = 'group' AND group_name IS NOT NULL AND target_user_id IS NULL) OR
    (audience = 'user'  AND group_name IS NULL     AND target_user_id IS NOT NULL))
);
-- one partial index per audience, so the visibility query is three index seeks
CREATE INDEX messages_all_time   ON messages(created_at DESC) WHERE audience = 'all';
CREATE INDEX messages_group_time ON messages(group_name, created_at DESC) WHERE audience = 'group';
CREATE INDEX messages_user_time  ON messages(target_user_id, created_at DESC) WHERE audience = 'user';
CREATE TRIGGER messages_cap AFTER INSERT ON messages BEGIN          -- MESSAGE_KEEP = 200, global
  DELETE FROM messages WHERE id NOT IN (SELECT id FROM messages ORDER BY created_at DESC, id DESC LIMIT 200);
END;

CREATE TABLE message_reads (
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at    TEXT NOT NULL,
  PRIMARY KEY (message_id, user_id)
);
CREATE INDEX message_reads_user ON message_reads(user_id, message_id);
```

Visibility query (learner feed), written as three UNION ALL branches so each uses its own partial index:

```sql
SELECT m.*, (mr.user_id IS NOT NULL) AS is_read FROM (
    SELECT id FROM messages WHERE audience = 'all'
    UNION ALL
    SELECT id FROM messages WHERE audience = 'group' AND group_name = ?
    UNION ALL
    SELECT id FROM messages WHERE audience = 'user'  AND target_user_id = ?
  ) v JOIN messages m ON m.id = v.id
  LEFT JOIN message_reads mr ON mr.message_id = m.id AND mr.user_id = ?
ORDER BY m.created_at DESC LIMIT 200;
```
The learner query must never select `message_reads` rows of other users; the admin "readBy" view joins them.

### Migration 007_assignment_tracking
Adds the tracking fields for the six-month uniqueness rule, the rotation period, the tier and the completion time. Forward-only; no table is rebuilt and no existing row is changed.
```sql
ALTER TABLE assignments  ADD COLUMN template_id TEXT CHECK (template_id IS NULL OR length(template_id) BETWEEN 1 AND 64);
ALTER TABLE assignments  ADD COLUMN period_key  TEXT CHECK (period_key IS NULL OR period_key GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');
ALTER TABLE assignments  ADD COLUMN tier        TEXT CHECK (tier IS NULL OR tier IN ('easy','medium','hard'));
ALTER TABLE assignments  ADD COLUMN started_at  TEXT;   -- first open; set once (first write wins)
ALTER TABLE submissions  ADD COLUMN duration_sec INTEGER CHECK (duration_sec IS NULL OR duration_sec BETWEEN 0 AND 86400);
CREATE INDEX assignments_user_template ON assignments(user_id, template_id, created_at);
CREATE TABLE assignment_template_history (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL CHECK (length(template_id) BETWEEN 1 AND 64),
  assigned_at TEXT NOT NULL,
  PRIMARY KEY (user_id, template_id, assigned_at)
);
```
- `duration_sec` is computed by the server: `submitted_at` minus `started_at`, stored only when `started_at` exists and the result is 0 to 86400 (`durationSeconds` in `src/lib/assignmentTracking.ts`). Otherwise NULL.
- `assignment_template_history` is the six-month record. A row is written with each template-based assignment (same transaction as the assignment insert). It is not capped: the 50-assignment trigger in `003` deletes only `assignments` rows. Rows leave only with the user (cascade). The window is read as `assigned_at >= now − 6 months`.
- Old rows keep NULL in every new column. Repository reads return `null` for them.
- Migration review: **pending DBA reviewer approval** (CAP decision: the cap trigger from 003 is deliberately unchanged).

### Migration 009_leads_and_automations
Demo-visitor leads, admin notification rules, and the outbox. Three new tables and one index on the outbox; no existing table is touched, so no rebuild and no runner header. Forward-only.
- `leads`: `id`, `name`, `email` (CHECK lowercase, 3 to 254), `phone` (optional, 7 to 20), `willingness` (`now`, `one_month`, `three_months`, `exploring`), `marketing_consent` (0/1), `source` (`demo`), `demo_user_id`, `created_at`. `demo_user_id` has **no foreign key**: the lead outlives the 24-hour demo cleanup. Indexes `leads_created`, `leads_email`.
- `notification_rules`: `trigger` (`lead_created`, `manual`), `audience` (`demo_leads`, `registered`, `all_leads`), `delay_minutes` (0 to 10080), `title`, `body`, `enabled`, timestamps.
- `notification_outbox`: one row per message to send. `rule_id` references `notification_rules` with `ON DELETE SET NULL`, so history survives a deleted rule. `recipient_kind` (`lead`, `user`), `channel` (`in_app`, `email`, `sms`), `status` (`queued`, `sent`, `failed`, `cancelled`). Index `notification_outbox_due (status, due_at)` serves the due-queue query.
- Nothing sends yet. The sender reads `listDueOutbox` and calls `markOutbox`.
- Migration review: **pending DBA reviewer approval**.

## 2. Indexes by query pattern

| Pattern (today's code) | Index / key |
| :--- | :--- |
| Sign-in by email (`findUserByEmail`, lowercased) | `users.email` UNIQUE COLLATE NOCASE (auto index) |
| Session lookup by token hash (`getSessionUser`) | `sessions.token_hash` PRIMARY KEY |
| Sessions by user / prune expired | `sessions_user`, `sessions_expires` |
| Rate limit count per email in window | `rate_limits_key_time (key, failed_at)` |
| Learner state by user | `learner_state.user_id` PRIMARY KEY |
| Skill map by user; due reviews | PK `(user_id, skill_id)`; `skill_progress_due` |
| Rolling accuracy window | `skill_history_window (user_id, skill_id, id)` |
| Attempts by user, newest first | `attempts_user_time (user_id, at DESC)` |
| Drill log by user and time | `session_logs_user_time (user_id, at DESC)` |
| Submissions by assignment (admin review list) | `submissions_assignment_time` |
| Submissions by owner (learner history, file route ownership) | `submissions_user_time`; file route uses PK |
| Assignments by user | `assignments_user_time` |
| Messages visible to all / group / user | three partial indexes (above) |
| Read state per user | PK `(message_id, user_id)`; `message_reads_user` |
| Pending approvals list | `users_status_created (status, created_at)` |
| Users in a group (admin filter, group messages) | `users_group` |
| Learning path in order | PK `(stage, position)` |

Verify with `EXPLAIN QUERY PLAN` once the repository code exists; the note is written before code, so the
plans are not yet checked.

## 3. PRAGMAs (set on every connection at open)

```sql
PRAGMA foreign_keys = ON;        -- per connection; cannot be changed inside a transaction, so set before BEGIN
PRAGMA journal_mode = WAL;       -- persistent for the file; safe readers during writes
PRAGMA busy_timeout = 5000;      -- wait up to 5 s on a lock instead of failing SQLITE_BUSY
PRAGMA synchronous = NORMAL;     -- WAL + NORMAL: durable across app crashes, may lose the last commit on power loss
PRAGMA trusted_schema = OFF;     -- hygiene: no untrusted functions from schema
```

One writer process only. Next.js dev runs one server process; do not run two servers against the file.

## 4. Migration order and backup (as implemented)
- Runner: `src/lib/db/migrate.ts`. Verifies applied checksums, then for each pending file: backup (only if a migration was already applied at the start of the run), `BEGIN IMMEDIATE`, apply, record, commit. Finally `quick_check` on the live file.
- Backup name: `data/backups/<YYYYMMDD-HHMMSS>-before-<NNN>.sqlite` (UTC); mode 0600; `quick_check` on the copy before the migration runs.
- Tests: `tests/db/migrate.test.ts`.

## 4a. Original plan (kept for reference)

Runner: `schema_migrations` tracks applied versions. At boot, if any migration is pending:
1. Verify checksums of applied migrations; refuse to start on mismatch.
2. Backup: `VACUUM INTO ?` with the bound path `data/backups/<YYYYMMDD-HHMMSS>-before-<NNN>.sqlite`.
   Date-only names collide when two migrations run the same day, so include the time and the target number.
   Then open the copy and run `PRAGMA quick_check`; fail the boot if it is not `ok`.
3. Apply each pending migration in its own `BEGIN IMMEDIATE` … `COMMIT`, with an insert into `schema_migrations`.

Order: `001_init` → `002_rules_path` → `003_assignments` → `004_messages` → `005_social_sign_in` (added later; adds `users.social_only` and `user_identities`) → `006_user_theme` (adds `users.theme`; drops `users_one_demo`, adds `users_demo_created`) → `007_assignment_tracking` (adds four `assignments` columns and `submissions.duration_sec`; creates `assignment_template_history`). 006 is the only migration that drops an index; no table is dropped.
Later changes: new migration files only; never edit an applied file (checksum check catches it).
Backups kept: last 14 (decision D6). They contain password hashes: same protection as the live file.

Restore: stop the server; copy the chosen backup over `data/mma.sqlite`; delete `data/mma.sqlite-wal` and
`-shm`; start; run `PRAGMA integrity_check`.

## 5. Cut-over from JSON

Importer: `importJson(db, { sourceDir })` in `src/lib/db/importJson.ts`, with `snapshotJson` for step 2. It has
no entry point yet (no CLI or npm script); a one-off script must call it. It never deletes, renames or edits
anything under `data/`; it writes only the database, and `snapshotJson` writes only under `data/backups/`.

1. Freeze: stop the server (or enable a maintenance response) so no JSON writes happen.
2. Copy, do not move: `data/*.json` and `data/users/` to `data/backups/json-<YYYYMMDD-HHMMSS>/`.
3. Migrate an empty `mma.sqlite` (step 4 runs; the first backup is of an empty file, so skip it on first run).
4. Import in one transaction, reading the JSON through the existing loaders:
   - `users.json`: `status` missing → `approved` (legacy accounts); `isDemo` missing → 0; `group` → `groups` row first.
   - `users/<id>/…`: per-user state, attempts, session log, assignments. Top-level `user-state.json` and friends
     are copied into the first admin's folder by the current code, so import the per-user copies; import the
     top-level file only when the admin folder has none. Submissions without `userId` → first admin's id.
   - `sessions.json`: keyed by token hash already. Skip rows with `expiresAt` in the past.
   - `rules.json`, `path.json`, `messages.json` (`readBy` → `message_reads`).
   - `assignments.json`, `uploads/` (files stay where they are; rows reference the names).
5. Idempotency: `import_runs (source_file, source_sha256)` UNIQUE. A file whose hash is already recorded is
   skipped. Rows with their own id are skipped when the id already exists (a `rowExists` pre-check in the importer,
   not an `ON CONFLICT` clause). Session log entries use `source_key` (sha256 of owner plus the entry fields)
   with `ON CONFLICT(source_key) DO NOTHING`. Planned, not implemented: a `--force` rerun that replaces the
   learner tables for the imported users.
6. Reconcile (below). Any mismatch aborts the transaction; nothing is committed.
7. Set `MMA_STORE=sqlite`; start; smoke-test sign-in, state save, one drill, one submission.
8. Keep the JSON files and the `json-…` copy for at least 30 days. The importer is never run again after the
   switch except as a rollback export (below).

Reconciliation (run after import; expected = counts from the JSON loaders):

```sql
SELECT 'users' t, COUNT(*) n FROM users
UNION ALL SELECT 'attempts', COUNT(*) FROM attempts
UNION ALL SELECT 'session_logs', COUNT(*) FROM session_logs
UNION ALL SELECT 'assignments', COUNT(*) FROM assignments
UNION ALL SELECT 'submissions', COUNT(*) FROM submissions
UNION ALL SELECT 'messages', COUNT(*) FROM messages
UNION ALL SELECT 'message_reads', COUNT(*) FROM message_reads
UNION ALL SELECT 'sessions', COUNT(*) FROM sessions;
SELECT user_id, SUM(attempts) FROM skill_progress GROUP BY user_id;   -- compare per user with JSON
PRAGMA foreign_key_check;  PRAGMA integrity_check;
```
Also compare the set of `upload_file` names with the files in `data/uploads/` (both directions).

Rollback (keeps JSON intact):
- While on SQLite, writes do not reach JSON. Switching back to `MMA_STORE=json` without an export loses them.
- Rollback path A (preferred, first days): stop; set `MMA_STORE=json`; the JSON files are the cut-over state.
- Rollback path B (after writes on SQLite): restore the pre-cut-over `VACUUM INTO` backup (implemented, see
  `data/README.md`). A planned `exportJson` (new files under `data/export-<timestamp>/`, never over the live JSON)
  is not implemented yet.
- Do not delete `mma.sqlite` or the JSON copies until the 30-day window ends.

## 6. Retention and caps

| Data | Cap | Enforced by | Why there |
| :--- | :--- | :--- | :--- |
| `attempts` | 200 per user | SQL trigger `attempts_cap` | no files; any writer keeps the cap |
| `session_logs` | 500 per user | SQL trigger | same |
| `skill_history` | 50 per user+skill | SQL trigger | same |
| `latency_samples` | 50 per user | SQL trigger | same |
| `messages` | 200 global | SQL trigger `messages_cap` | matches `MESSAGE_KEEP` (global) |
| `rate_limits` | 15-minute window | SQL trigger on insert | keeps the table small without a job |
| `submissions` | 20 per assignment | SQL trigger `submissions_cap` | the delete leaves a `file_tombstones` row |
| `assignments` | 50 per user | SQL trigger `assignments_cap` | cascades to submissions, which tombstone their files |
| upload files | follow submissions | app sweep of `file_tombstones` | SQL cannot unlink files |
| `sessions` (expired) | 14 days | app: `DELETE … WHERE expires_at <= ?` on sign-in | same as today's prune |

Verify in a test that the cascade from `assignments` to `submissions` fires `submissions_tombstone`; if SQLite
does not fire it, the app deletes the submission files itself before the cascade. Triggers are the chosen
mechanism, not an app convention, so that a new code path cannot skip the cap.

## 7. Security

- Every statement is a prepared statement with `?` placeholders. No string concatenation of values.
- Nothing from a request body becomes SQL text, a table name, a column name or an ORDER BY clause. Sort
  orders come from fixed code constants.
- Route handlers call repository functions only; no raw SQL in `src/app/api/**`.
- `password_hash` exists only in `users`. Public projections use explicit column lists (no `SELECT *`);
  a test asserts that `toPublic`-style output has no `password_hash`.
- `answer` (`assignment_items`) and `expected` (`submission_answers`) are excluded from learner responses at the
  API layer; the admin key route is the only reader.
- Sessions store only `token_hash` (sha256), as today.
- `data/mma.sqlite*`, `data/backups/` and `data/uploads/` are git-ignored and never under `public/`.
  File mode 0600 for the database and backups.
- The file routes check `submissions.user_id` before reading `upload_file`.
- Foreign keys ON stops orphan rows; CHECK constraints stop out-of-range values even if the app validation is bypassed.

## 8. Decisions for the user

- D1 Driver: `node:sqlite` (built into Node; the local Node is v22.23.5, so available; still flagged experimental
  in some versions) or `better-sqlite3` (native build, mature). Recommendation: `better-sqlite3` for stability
  unless the no-native-build rule matters more.
- D2 Keep the JSON files after cut-over as a read-only archive (recommended) or delete them after 30 days.
- D3 `learning_path.skill_id UNIQUE`: a skill appears once in the path. Confirm `validatePath` enforces this; if
  the admin may list a skill in two stages, drop the UNIQUE and keep `PRIMARY KEY (stage, position)`.
- D4 Groups as a table (recommended, enables FK and the admin group list) or free text as in the JSON.
- D5 Rollback after writes on SQLite needs an export tool; build it now or accept restore-from-backup only.
- D6 Backup retention: 14 copies (proposed).
- D7 Single-process constraint: fine for local use; a second server process or a hosted deploy needs a new
  decision (the rate limiter in SQLite is per database, not per process).

## 9. Open risks and fields to confirm

- R1 Fields still in progress: approvals (`status`), demo (`isDemo`), path, messages (`audience`, `readBy`),
  and the drill entry fields in `session-logs.json`. The DDL above assumes the request's field list; the
  importer must map legacy rows (missing `status` → approved, missing `isDemo` → 0).
- R2 Enum/range values assumed, to confirm in code: `assignments.level` 1–5; `accuracy` 0–1 (not percent) in
  `AttemptSummary`; `daily_minutes` 1–240; `upload_bytes` maximum; stage per skill; `profile` strings.
- R3 `skill_history` and `session_logs` overlap (both record drills). Kept separate because the caps and
  meanings differ (50 per skill vs 500 per user). Consider deriving `last20` later.
- R4 `best_zero_hint_streak >= zero_hint_streak` is an invariant the reducer must keep; the importer rejects a
  row that breaks it, so a legacy file with a violation stops the cut-over (fix the data, do not drop the CHECK).
- R5 Triggers: the cascade-tombstone behaviour must be tested (§6).
- R6 Single writer: SQLite serialises writes. Fine for this app; long write transactions (the importer, the
  path PUT) block the server for their duration.
- R7 `groups` deletion is RESTRICT while messages reference the group; admins must re-target first.
- R8 Not verified here: no SQL was executed against a live database; the DDL is checked by the DBA review step
  (`sqlite3` syntax check) and by the engineer's migration test.

## 10. Verification (this change)
- `npx tsc --noEmit`: clean.
- `npx vitest run`: all files pass (40 files, 380 tests at the time of writing, including the 55 new database tests).
- Database tests (temp files only; `vitest.config.mts` also points `MMA_DB_FILE` at a temp guard file):
  - `tests/db/migrate.test.ts`: fresh apply, idempotent re-run, backups before pending migrations with `quick_check`, checksum refusal, 14-backup retention, duplicate numbers.
  - `tests/db/schema.test.ts`: email CHECK (upper case rejected), unique email, foreign keys on, one demo account, token-hash CHECK, seeds equal `SKILL_ORDER`, `SKILL_STAGE`, error tags, default rules and path, D3 UNIQUE, `EXPLAIN QUERY PLAN` shows `SEARCH` (not `SCAN`) for sign-in by email, session by token hash, learner state by user, attempts by user.
  - `tests/db/caps.test.ts`: attempts 200, session logs 500, messages 200, submissions 20, assignments 50 with the cascade tombstone, skill history and latency 50, rate-limit window.
  - `tests/db/repositories.test.ts`: round trips for users, sessions, learner state, attempts, session logs, assignments with reviews, rules, path, messages with visibility and read flags.
  - `tests/db/importJson.test.ts`: full import with reconciliation, idempotent re-run, source files unchanged, `snapshotJson`, rollback on reject, rollback on mismatch, missing upload, legacy top-level mapping.
  - `tests/db/sqliteStore.test.ts`: the flag path end to end (sign-up, approval gate, sessions, rate limit, state with stale guard, attempts, logs, rules, path, messages, assignments, demo reset).
- Test isolation: `vitest.config.mts` sets `MMA_DATA_DIR` and `MMA_DB_FILE` to fresh temp folders per run. `userDataDir` resolves the folder at call time, so tests that mock `apiPaths` constants cannot reach `data/`. The sha256 of `data/*.json` was compared before and after the full run: unchanged.
- Review follow-up (DBA CHANGES REQUIRED): sign-in lookup by id, password-free admin list (`listUserRows`), transactions around approval, review, message creation, and the submission ownership check (`assignmentOwned`); the design-note wording for the importer was corrected.
- Not verified: a live `next dev` or `next build` (not run by instruction); the Next.js runtime load of `better-sqlite3`; a real cut-over against `data/`.

