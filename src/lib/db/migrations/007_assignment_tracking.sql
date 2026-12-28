-- 007_assignment_tracking: template identity, rotation period, tier, start time and completion time.
-- Forward-only. Existing rows keep NULL in every new column. No table is rebuilt; the 50-assignment cap trigger
-- in 003 is unchanged, so the six-month history lives in assignment_template_history, which the cap never touches.

ALTER TABLE assignments ADD COLUMN template_id TEXT CHECK (template_id IS NULL OR length(template_id) BETWEEN 1 AND 64);
ALTER TABLE assignments ADD COLUMN period_key  TEXT CHECK (period_key IS NULL OR period_key GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');
ALTER TABLE assignments ADD COLUMN tier        TEXT CHECK (tier IS NULL OR tier IN ('easy','medium','hard'));
ALTER TABLE assignments ADD COLUMN started_at  TEXT;   -- first open of the assignment; set once (first write wins)

-- server-computed: submitted_at minus started_at, stored only when started_at exists and the result is 0 to 86400
ALTER TABLE submissions ADD COLUMN duration_sec INTEGER CHECK (duration_sec IS NULL OR duration_sec BETWEEN 0 AND 86400);

CREATE INDEX IF NOT EXISTS assignments_user_template ON assignments(user_id, template_id, created_at);

-- one row per (user, template, generation time). Written on generation, never capped; removed only by the user's cascade.
CREATE TABLE IF NOT EXISTS assignment_template_history (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL CHECK (length(template_id) BETWEEN 1 AND 64),
  assigned_at TEXT NOT NULL,
  PRIMARY KEY (user_id, template_id, assigned_at)
);
CREATE INDEX IF NOT EXISTS assignment_template_history_user_time ON assignment_template_history(user_id, assigned_at);
