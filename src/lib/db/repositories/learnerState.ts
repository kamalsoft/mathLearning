// Learner state (LearnerState, schemaVersion 2) split into rows. A save replaces the user's rows in one transaction.
import type { ErrorTag, LearnerState } from "../../../core/types";
import { ERROR_TAGS } from "../refData";
import { emptyProgress, SKILL_ORDER, type SkillId, type SkillProgress } from "../../skills";
import type { Db } from "../connection";
import { StaleStateError, StoreValidationError } from "../errors";
import type { SectionsRecord } from "../../sections";
import { StateFileError } from "../../atomicJson";

// A corrupt sections_json must not reach the app: it throws StateFileError, which the state route maps to its 500.
function parseSections(text: string): SectionsRecord {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new StateFileError("learner_state.sections_json");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new StateFileError("learner_state.sections_json");
  const { foundationsCheck, overrides } = parsed as { foundationsCheck?: unknown; overrides?: unknown };
  if (overrides !== undefined && !Array.isArray(overrides)) throw new StateFileError("learner_state.sections_json");
  return { ...(foundationsCheck !== undefined ? { foundationsCheck } : {}), overrides: (overrides ?? []) } as SectionsRecord;
}

export function getLearnerState(db: Db, userId: string): LearnerState | null {
  const head = db.prepare("SELECT started_on, active_skill_id, zero_hint_streak, best_zero_hint_streak, updated_at, sections_json FROM learner_state WHERE user_id = ?")
    .get(userId) as { started_on: string; active_skill_id: SkillId; zero_hint_streak: number; best_zero_hint_streak: number; updated_at: string; sections_json: string | null } | undefined;
  if (!head) return null;

  const progress = db.prepare("SELECT skill_id, unlocked, in_skill_map, attempts, correct, box, due_at, last_practiced_at, mod9_checks FROM skill_progress WHERE user_id = ?")
    .all(userId) as { skill_id: SkillId; unlocked: number; in_skill_map: number; attempts: number; correct: number; box: number; due_at: string | null; last_practiced_at: string | null; mod9_checks: number }[];
  const history = db.prepare("SELECT skill_id, correct FROM skill_history WHERE user_id = ? ORDER BY id").all(userId) as { skill_id: SkillId; correct: number }[];
  const window = new Map<string, boolean[]>();
  for (const h of history) window.set(h.skill_id, [...(window.get(h.skill_id) ?? []), h.correct === 1]);

  const skills: Partial<Record<SkillId, SkillProgress>> = {};
  for (const p of progress.filter((x) => x.in_skill_map === 1)) {
    skills[p.skill_id] = {
      attempts: p.attempts, correct: p.correct, last20: window.get(p.skill_id) ?? [], box: p.box,
      dueAt: p.due_at, lastPracticedAt: p.last_practiced_at, mod9Checks: p.mod9_checks,
    };
  }
  const unlocked = SKILL_ORDER.filter((s) => progress.some((p) => p.skill_id === s && p.unlocked === 1));

  const tags = db.prepare("SELECT error_tag_id, count FROM learner_error_counts WHERE user_id = ?").all(userId) as { error_tag_id: ErrorTag; count: number }[];
  const latency = db.prepare("SELECT latency_ms FROM latency_samples WHERE user_id = ? ORDER BY id").all(userId) as { latency_ms: number }[];

  return {
    userId,
    schemaVersion: 2,
    startedOn: head.started_on,
    activeSkill: head.active_skill_id,
    unlocked,
    skills,
    openErrorTags: Object.fromEntries(tags.map((t) => [t.error_tag_id, t.count])),
    zeroHintStreak: head.zero_hint_streak,
    bestZeroHintStreak: head.best_zero_hint_streak,
    recentLatencyMs: latency.map((l) => l.latency_ms),
    ...(head.sections_json ? { sections: parseSections(head.sections_json) } : {}),
    updatedAt: head.updated_at,
  };
}

// Replaces the user's state. Rejects a state older than the stored one (StaleStateError), checked inside the transaction.
export function saveLearnerState(db: Db, userId: string, state: LearnerState): void {
  for (const k of Object.keys(state.openErrorTags)) if (!ERROR_TAGS.includes(k as ErrorTag)) throw new StoreValidationError(`unknown error tag ${k}`);
  const skillIds = new Set<string>([...Object.keys(state.skills), ...state.unlocked]);
  for (const s of skillIds) if (!SKILL_ORDER.includes(s as SkillId)) throw new StoreValidationError(`unknown skill ${s}`);

  db.transaction(() => {
    const current = db.prepare("SELECT updated_at FROM learner_state WHERE user_id = ?").get(userId) as { updated_at: string } | undefined;
    if (current && Date.parse(state.updatedAt) < Date.parse(current.updated_at)) throw new StaleStateError();

    db.prepare(`INSERT INTO learner_state (user_id, schema_version, started_on, active_skill_id, zero_hint_streak, best_zero_hint_streak, updated_at, sections_json)
      VALUES (@user_id, 2, @started_on, @active, @zero, @best, @updated_at, @sections)
      ON CONFLICT(user_id) DO UPDATE SET started_on = excluded.started_on, active_skill_id = excluded.active_skill_id,
        zero_hint_streak = excluded.zero_hint_streak, best_zero_hint_streak = excluded.best_zero_hint_streak, updated_at = excluded.updated_at, sections_json = excluded.sections_json`).run({
      user_id: userId, started_on: state.startedOn, active: state.activeSkill, zero: state.zeroHintStreak, best: state.bestZeroHintStreak, updated_at: state.updatedAt,
      sections: state.sections ? JSON.stringify(state.sections) : null,
    });

    // Deleting skill_progress cascades to skill_history; both are rewritten below.
    db.prepare("DELETE FROM skill_progress WHERE user_id = ?").run(userId);
    const insProgress = db.prepare(`INSERT INTO skill_progress (user_id, skill_id, unlocked, in_skill_map, attempts, correct, box, due_at, last_practiced_at, mod9_checks)
      VALUES (@user_id, @skill_id, @unlocked, @in_map, @attempts, @correct, @box, @due_at, @last_practiced_at, @mod9_checks)`);
    const insHistory = db.prepare("INSERT INTO skill_history (user_id, skill_id, correct) VALUES (?, ?, ?)");
    for (const s of skillIds) {
      const p = state.skills[s as SkillId] ?? emptyProgress();
      insProgress.run({
        user_id: userId, skill_id: s, unlocked: state.unlocked.includes(s as SkillId) ? 1 : 0, in_map: state.skills[s as SkillId] ? 1 : 0,
        attempts: p.attempts, correct: p.correct,
        box: p.box, due_at: p.dueAt, last_practiced_at: p.lastPracticedAt, mod9_checks: p.mod9Checks,
      });
      for (const c of p.last20) insHistory.run(userId, s, c ? 1 : 0);
    }

    db.prepare("DELETE FROM latency_samples WHERE user_id = ?").run(userId);
    const insLatency = db.prepare("INSERT INTO latency_samples (user_id, latency_ms) VALUES (?, ?)");
    for (const ms of state.recentLatencyMs) insLatency.run(userId, ms);

    db.prepare("DELETE FROM learner_error_counts WHERE user_id = ?").run(userId);
    const insTag = db.prepare("INSERT INTO learner_error_counts (user_id, error_tag_id, count) VALUES (?, ?, ?)");
    for (const [tag, count] of Object.entries(state.openErrorTags)) insTag.run(userId, tag, count);
  })();
}

// Demo reset: removes the learner's state rows (skill_progress cascades to skill_history).
export function clearLearnerState(db: Db, userId: string): void {
  db.transaction(() => {
    db.prepare("DELETE FROM skill_progress WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM latency_samples WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM learner_error_counts WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM learner_state WHERE user_id = ?").run(userId);
  })();
}
