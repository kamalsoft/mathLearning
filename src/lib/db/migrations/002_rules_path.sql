-- 002_rules_path: admin-owned global level rules and learning path. Seeded with the defaults from rules.ts and path.ts.

CREATE TABLE rules (
  stage                  INTEGER PRIMARY KEY CHECK (stage BETWEEN 1 AND 5),
  mastery_threshold      REAL NOT NULL CHECK (mastery_threshold BETWEEN 0.5 AND 1),
  mastery_window         INTEGER NOT NULL CHECK (mastery_window BETWEEN 5 AND 50),
  min_attempts_per_skill INTEGER NOT NULL CHECK (min_attempts_per_skill BETWEEN 1 AND 200),
  mod_nine_min_percent   INTEGER NOT NULL CHECK (mod_nine_min_percent BETWEEN 0 AND 100),
  max_open_error_tags    INTEGER NOT NULL CHECK (max_open_error_tags BETWEEN 0 AND 50),
  updated_at             TEXT NOT NULL,
  updated_by             TEXT REFERENCES users(id) ON DELETE SET NULL
);

INSERT INTO rules (stage, mastery_threshold, mastery_window, min_attempts_per_skill, mod_nine_min_percent, max_open_error_tags, updated_at) VALUES
  (1, 0.9, 20, 20, 0, 50, '2026-01-01T00:00:00.000Z'),
  (2, 0.9, 20, 20, 0, 50, '2026-01-01T00:00:00.000Z'),
  (3, 0.9, 20, 20, 0, 50, '2026-01-01T00:00:00.000Z'),
  (4, 0.9, 20, 20, 0, 50, '2026-01-01T00:00:00.000Z'),
  (5, 0.9, 20, 20, 0, 50, '2026-01-01T00:00:00.000Z');

-- one row per skill (skill_id UNIQUE: a skill sits in one stage, decision D3); position orders it inside its stage
CREATE TABLE learning_path (
  stage    INTEGER NOT NULL CHECK (stage BETWEEN 1 AND 5),
  position INTEGER NOT NULL CHECK (position >= 0),
  skill_id TEXT NOT NULL UNIQUE REFERENCES skills(id),
  PRIMARY KEY (stage, position)
);

INSERT INTO learning_path (stage, position, skill_id) VALUES
  (1, 0, 'x2'), (1, 1, 'x11'), (1, 2, 'x12'), (1, 3, 'x5'), (1, 4, 'x6'),
  (1, 5, 'x7'), (1, 6, 'x9'), (1, 7, 'x8'), (1, 8, 'x4'), (1, 9, 'x3'),
  (2, 0, 'eleven_add'), (2, 1, 'mod9'),
  (3, 0, 'ut_2x2'), (3, 1, 'ut_3x2'), (3, 2, 'ut_4x3'),
  (4, 0, 'div_1digit'), (4, 1, 'square'),
  (5, 0, 'x25'), (5, 1, 'x125'), (5, 2, 'complement');
