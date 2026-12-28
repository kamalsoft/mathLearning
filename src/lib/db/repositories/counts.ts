// Read-only checks for reconciliation after the JSON import. Fixed SQL text, no parameters from outside.
import type { Db } from "../connection";

export function tableCounts(db: Db): Record<string, number> {
  const rows = db.prepare(`SELECT 'users' AS t, COUNT(*) AS n FROM users
    UNION ALL SELECT 'sessions', COUNT(*) FROM sessions
    UNION ALL SELECT 'attempts', COUNT(*) FROM attempts
    UNION ALL SELECT 'session_logs', COUNT(*) FROM session_logs
    UNION ALL SELECT 'learner_state', COUNT(*) FROM learner_state
    UNION ALL SELECT 'assignments', COUNT(*) FROM assignments
    UNION ALL SELECT 'submissions', COUNT(*) FROM submissions
    UNION ALL SELECT 'messages', COUNT(*) FROM messages
    UNION ALL SELECT 'message_reads', COUNT(*) FROM message_reads
    UNION ALL SELECT 'groups', COUNT(*) FROM groups
    UNION ALL SELECT 'user_identities', COUNT(*) FROM user_identities`).all() as { t: string; n: number }[];
  return Object.fromEntries(rows.map((r) => [r.t, r.n]));
}

// Sum of skill attempts per user, to compare with each learner's JSON skill map.
export function attemptSumsByUser(db: Db): Record<string, number> {
  const rows = db.prepare("SELECT user_id, SUM(attempts) AS total FROM skill_progress GROUP BY user_id").all() as { user_id: string; total: number }[];
  return Object.fromEntries(rows.map((r) => [r.user_id, r.total]));
}

export function integrityProblems(db: Db): { integrity: string; foreignKeyViolations: number } {
  const integrity = String(db.pragma("integrity_check", { simple: true }));
  const fk = db.pragma("foreign_key_check") as unknown[];
  return { integrity, foreignKeyViolations: fk.length };
}

const EXISTS = {
  users: "SELECT 1 AS ok FROM users WHERE id = ?",
  sessions: "SELECT 1 AS ok FROM sessions WHERE token_hash = ?",
  attempts: "SELECT 1 AS ok FROM attempts WHERE id = ?",
  assignments: "SELECT 1 AS ok FROM assignments WHERE id = ?",
  submissions: "SELECT 1 AS ok FROM submissions WHERE id = ?",
  messages: "SELECT 1 AS ok FROM messages WHERE id = ?",
} as const;

// Importer only: lets a re-run skip rows that are already in the database.
export function rowExists(db: Db, table: keyof typeof EXISTS, id: string): boolean {
  return db.prepare(EXISTS[table]).get(id) !== undefined;
}
