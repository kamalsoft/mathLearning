-- 003_assignments: assignments, their items, submissions with per-item answers, teacher reviews, upload tombstones.
-- Caps (50 assignments per user, 20 submissions per assignment) are triggers, so no writer can skip them.

CREATE TABLE assignments (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  level      INTEGER NOT NULL CHECK (level BETWEEN 1 AND 5),
  seed       INTEGER NOT NULL CHECK (seed >= 0),
  created_at TEXT NOT NULL
);
CREATE INDEX assignments_user_time ON assignments(user_id, created_at DESC);

CREATE TABLE assignment_skills (
  assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  position      INTEGER NOT NULL CHECK (position >= 0),
  skill_id      TEXT NOT NULL REFERENCES skills(id),
  PRIMARY KEY (assignment_id, skill_id)
);

CREATE TABLE assignment_items (
  assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  n             INTEGER NOT NULL CHECK (n >= 1),
  skill_id      TEXT NOT NULL REFERENCES skills(id),
  spec_json     TEXT NOT NULL CHECK (json_valid(spec_json)),   -- DrillSpec: generator params, never filtered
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
);
-- note may be empty: the JSON store allows it, so only the upper bound is enforced
CREATE TABLE teacher_review_items (
  submission_id TEXT NOT NULL REFERENCES teacher_reviews(submission_id) ON DELETE CASCADE,
  n             INTEGER NOT NULL CHECK (n >= 1),
  note          TEXT NOT NULL CHECK (length(note) <= 500),
  PRIMARY KEY (submission_id, n)
);

-- upload files whose rows were deleted; the app unlinks them (sweepUploads) and deletes the tombstone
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
