// Drill log entries (the session-logs file). Capped at 500 per user by the session_logs_cap trigger.
import type { ErrorTag } from "../../../core/types";
import type { SkillId } from "../../skills";
import type { Db } from "../connection";
import { StoreValidationError } from "../errors";
import { ERROR_TAGS } from "../refData";

export interface SessionLogEntry {
  skill: SkillId;
  correct: boolean;
  errorTag?: string | null;
  latencyMs?: number | null;
  hintsUsed?: number | null;
  at: string;
}

// sourceKey is set by the importer; live writes leave it null (a NULL never conflicts with the UNIQUE index).
// Returns false when the sourceKey was already imported.
export function insertSessionLog(db: Db, userId: string, e: SessionLogEntry, sourceKey: string | null = null): boolean {
  if (e.errorTag != null && !ERROR_TAGS.includes(e.errorTag as ErrorTag)) throw new StoreValidationError(`unknown error tag ${e.errorTag}`);
  const r = db.prepare(`INSERT INTO session_logs (user_id, at, skill_id, correct, latency_ms, error_tag_id, hints_used, source_key)
    VALUES (@user_id, @at, @skill_id, @correct, @latency_ms, @error_tag_id, @hints_used, @source_key)
    ON CONFLICT(source_key) DO NOTHING`).run({
    user_id: userId, at: e.at, skill_id: e.skill, correct: e.correct ? 1 : 0, latency_ms: e.latencyMs ?? null,
    error_tag_id: e.errorTag ?? null, hints_used: e.hintsUsed ?? null, source_key: sourceKey,
  });
  return r.changes === 1;
}


export function clearSessionLogs(db: Db, userId: string): void {
  db.prepare("DELETE FROM session_logs WHERE user_id = ?").run(userId);
}
