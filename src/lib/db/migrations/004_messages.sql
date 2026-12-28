-- 004_messages: admin messages (global cap 200) and per-user read marks. The groups table is in 001.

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
CREATE TRIGGER messages_cap AFTER INSERT ON messages BEGIN
  DELETE FROM messages WHERE id NOT IN (SELECT id FROM messages ORDER BY created_at DESC, id DESC LIMIT 200);
END;

CREATE TABLE message_reads (
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at    TEXT NOT NULL,
  PRIMARY KEY (message_id, user_id)
);
CREATE INDEX message_reads_user ON message_reads(user_id, message_id);
