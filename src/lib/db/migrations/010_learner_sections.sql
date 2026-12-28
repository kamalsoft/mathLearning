-- Sections progress (Foundations check result and admin section overrides) as JSON on the learner's state head row.
ALTER TABLE learner_state ADD COLUMN sections_json TEXT;
