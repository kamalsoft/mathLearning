// Sign-in sessions. Only the sha256 of the token is stored, as in the JSON store.
import type { Db } from "../connection";

export function insertSession(db: Db, tokenHash: string, userId: string, createdAt: string, expiresAt: string): void {
  db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(tokenHash, userId, createdAt, expiresAt);
}

export function findSession(db: Db, tokenHash: string): { userId: string; expiresAt: string } | undefined {
  const r = db.prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?").get(tokenHash) as { user_id: string; expires_at: string } | undefined;
  return r && { userId: r.user_id, expiresAt: r.expires_at };
}

export function deleteSession(db: Db, tokenHash: string): void {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
}

// Removes every sign-in session of the given users (bound parameters; one statement per user).
export function deleteSessionsForUser(db: Db, userId: string): number {
  return db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId).changes;
}

export function pruneSessions(db: Db, nowIso: string): number {
  return db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(nowIso).changes;
}
