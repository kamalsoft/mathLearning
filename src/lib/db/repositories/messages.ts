// Admin messages and read marks. Learner reads never expose other users' read marks; the admin list does.
import type { Audience } from "../../messageStore";
import type { Db } from "../connection";

export interface MessageRecord {
  id: string; createdAt: string; title: string; body: string; audience: Audience;
  group?: string; userId?: string; from: string; readBy: string[];
}

interface Row {
  id: string; created_at: string; title: string; body: string; audience: Audience; group_name: string | null;
  target_user_id: string | null; from_user_id: string;
}

const toRecord = (r: Row, readBy: string[]): MessageRecord => ({
  id: r.id, createdAt: r.created_at, title: r.title, body: r.body, audience: r.audience,
  ...(r.group_name !== null ? { group: r.group_name } : {}),
  ...(r.target_user_id !== null ? { userId: r.target_user_id } : {}),
  from: r.from_user_id, readBy,
});

const COLS = "id, created_at, title, body, audience, group_name, target_user_id, from_user_id";

// Admin view: every message with its read list.
export function listAllMessages(db: Db): MessageRecord[] {
  const reads = db.prepare("SELECT message_id, user_id FROM message_reads ORDER BY read_at").all() as { message_id: string; user_id: string }[];
  const byMessage = new Map<string, string[]>();
  for (const r of reads) byMessage.set(r.message_id, [...(byMessage.get(r.message_id) ?? []), r.user_id]);
  const rows = db.prepare(`SELECT ${COLS} FROM messages ORDER BY created_at DESC, id DESC`).all() as Row[];
  return rows.map((r) => toRecord(r, byMessage.get(r.id) ?? []));
}

// Learner view: visible messages only. readBy holds just the reader's own id, so a read flag can be derived without leaking others.
// Three UNION ALL branches let each audience use its partial index (see 004_messages.sql).
export function listVisibleMessages(db: Db, userId: string, group: string | null): MessageRecord[] {
  const rows = db.prepare(`SELECT m.id, m.created_at, m.title, m.body, m.audience, m.group_name, m.target_user_id, m.from_user_id,
      (mr.user_id IS NOT NULL) AS is_read FROM (
      SELECT id FROM messages WHERE audience = 'all'
      UNION ALL
      SELECT id FROM messages WHERE audience = 'group' AND group_name = @group
      UNION ALL
      SELECT id FROM messages WHERE audience = 'user' AND target_user_id = @userId
    ) v JOIN messages m ON m.id = v.id
    LEFT JOIN message_reads mr ON mr.message_id = m.id AND mr.user_id = @userId
    ORDER BY m.created_at DESC LIMIT 200`).all({ userId, group }) as (Row & { is_read: number })[];
  return rows.map((r) => toRecord(r, r.is_read === 1 ? [userId] : []));
}

export function insertMessage(db: Db, m: Omit<MessageRecord, "readBy">): void {
  db.prepare(`INSERT INTO messages (id, created_at, title, body, audience, group_name, target_user_id, from_user_id)
    VALUES (@id, @created_at, @title, @body, @audience, @group_name, @target_user_id, @from_user_id)`).run({
    id: m.id, created_at: m.createdAt, title: m.title, body: m.body, audience: m.audience,
    group_name: m.group ?? null, target_user_id: m.userId ?? null, from_user_id: m.from,
  });
}

// Marks a message read for a user who can see it. Returns false when the message is not visible to that user.
export function markRead(db: Db, messageId: string, userId: string, group: string | null, at: string): boolean {
  return db.transaction(() => {
    const visible = db.prepare(`SELECT 1 AS ok FROM messages WHERE id = @id AND (audience = 'all'
      OR (audience = 'group' AND group_name = @group) OR (audience = 'user' AND target_user_id = @userId))`).get({ id: messageId, group, userId });
    if (!visible) return false;
    db.prepare("INSERT OR IGNORE INTO message_reads (message_id, user_id, read_at) VALUES (?, ?, ?)").run(messageId, userId, at);
    return true;
  })();
}

// Importer only: copies a read mark from the JSON readBy list. The JSON keeps no read time, so the import time is used.
export function importRead(db: Db, messageId: string, userId: string, at: string): void {
  db.prepare("INSERT OR IGNORE INTO message_reads (message_id, user_id, read_at) VALUES (?, ?, ?)").run(messageId, userId, at);
}
