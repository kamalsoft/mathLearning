// Quiz attempts (AttemptSummary). Capped at 200 per user by the attempts_cap trigger.
import type { AttemptSummary, QuizItemResult } from "../../reportScoring";
import type { ErrorTag } from "../../../core/types";
import type { Db } from "../connection";
import { StoreValidationError } from "../errors";
import { ERROR_TAGS } from "../refData";

interface Row {
  id: string; at: string; items: number; accuracy: number; median_sec: number; delta_accuracy: number | null;
  delta_median_sec: number | null; resolved_tags_json: string; results_json: string;
}

// Oldest first, as the JSON file keeps them. The caller takes the last entry as the previous attempt.
export function listAttempts(db: Db, userId: string): AttemptSummary[] {
  const rows = db.prepare(`SELECT id, at, items, accuracy, median_sec, delta_accuracy, delta_median_sec, resolved_tags_json, results_json
    FROM attempts WHERE user_id = ? ORDER BY at, rowid`).all(userId) as Row[];
  const tags = db.prepare(`SELECT t.attempt_id, t.error_tag_id FROM attempt_error_tags t
    JOIN attempts a ON a.id = t.attempt_id WHERE a.user_id = ? ORDER BY t.error_tag_id`).all(userId) as { attempt_id: string; error_tag_id: string }[];
  const byAttempt = new Map<string, string[]>();
  for (const t of tags) byAttempt.set(t.attempt_id, [...(byAttempt.get(t.attempt_id) ?? []), t.error_tag_id]);
  return rows.map((r) => ({
    id: r.id, at: r.at, items: r.items, accuracy: r.accuracy, medianSec: r.median_sec,
    errorTags: byAttempt.get(r.id) ?? [],
    deltaAccuracy: r.delta_accuracy, deltaMedianSec: r.delta_median_sec,
    resolvedErrorTags: JSON.parse(r.resolved_tags_json) as string[],
    results: JSON.parse(r.results_json) as QuizItemResult[],
  }));
}

export function insertAttempt(db: Db, userId: string, s: AttemptSummary): void {
  for (const t of s.errorTags) if (!ERROR_TAGS.includes(t as ErrorTag)) throw new StoreValidationError(`unknown error tag ${t}`);
  db.transaction(() => {
    db.prepare(`INSERT INTO attempts (id, user_id, at, items, accuracy, median_sec, delta_accuracy, delta_median_sec, resolved_tags_json, results_json)
      VALUES (@id, @user_id, @at, @items, @accuracy, @median_sec, @delta_accuracy, @delta_median_sec, @resolved, @results)`).run({
      id: s.id, user_id: userId, at: s.at, items: s.items, accuracy: s.accuracy, median_sec: s.medianSec,
      delta_accuracy: s.deltaAccuracy, delta_median_sec: s.deltaMedianSec,
      resolved: JSON.stringify(s.resolvedErrorTags), results: JSON.stringify(s.results),
    });
    const tag = db.prepare("INSERT INTO attempt_error_tags (attempt_id, error_tag_id) VALUES (?, ?)");
    for (const t of s.errorTags) tag.run(s.id, t);
  })();
}

export function clearAttempts(db: Db, userId: string): void {
  db.prepare("DELETE FROM attempts WHERE user_id = ?").run(userId);
}
