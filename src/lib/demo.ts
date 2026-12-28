// Demo account seed. Pure: the same `now` always yields the same state. Stage 1 is mostly mastered, stage 2 is in progress.
import type { LearnerState } from "@/core/types";
import { emptyProgress, type SkillId, type SkillProgress } from "./skills";
import { initialState } from "./state";
import { summarizeAttempt, type AttemptSummary, type QuizItemResult } from "./reportScoring";

const item = (skill: SkillId, correct: boolean, latencyMs: number, errorTag: string | null, expected: string): QuizItemResult =>
  ({ skill, correct, latencyMs, errorTag, expected, submitted: correct ? expected : "0" + expected.slice(1) });

// Two fixed quiz attempts (the second builds on the first's delta fields), so the attempt history is never empty.
// attempts.id is a global primary key, so the ids carry the user id: two demo visitors never collide.
export function demoSeedAttempts(now: Date, userId: string): AttemptSummary[] {
  const at = now.toISOString();
  const first = summarizeAttempt([
    item("x2", true, 2100, null, "2468"),
    item("x11", false, 3900, "wrong_rule_formula", "1518"),
    item("x5", true, 3300, null, "3145"),
    item("eleven_add", false, 4600, "missed_odd_plus_5", "2857"),
  ], null, at, `att_demo_${userId}_1`);
  const second = summarizeAttempt([
    item("x2", true, 1900, null, "3570"),
    item("x11", true, 2800, null, "1518"),
    item("x5", true, 3000, null, "4023"),
    item("eleven_add", true, 3700, null, "2857"),
  ], first, at, `att_demo_${userId}_2`);
  return [first, second];
}

export const DEMO_USER_ID_LABEL = "demo";

// Builds a progress record from a fixed outcome pattern (true = correct), so the seed never depends on randomness.
function progress(pattern: string, mod9Checks: number, lastPracticedAt: string): SkillProgress {
  const last20 = [...pattern].map((c) => c === "1");
  return {
    ...emptyProgress(),
    attempts: last20.length + 5,
    correct: last20.filter(Boolean).length + 4,
    last20,
    box: last20.every(Boolean) ? 2 : 1,
    dueAt: null,
    lastPracticedAt,
    mod9Checks,
  };
}

export function demoSeedState(now: Date): LearnerState {
  const at = now.toISOString();
  const day = at.slice(0, 10);
  const state = initialState(now, DEMO_USER_ID_LABEL);
  const skills: Partial<Record<SkillId, SkillProgress>> = {
    x2: progress("11111111111111111111", 0, at),
    x11: progress("11111111111111111110", 0, at),
    x12: progress("11111111111111111101", 0, at),
    x5: progress("11101110111011101110", 0, at),
    x6: progress("1101", 0, at),
    eleven_add: progress("1110111011", 3, at),
  };
  return {
    ...state,
    startedOn: day,
    activeSkill: "x5",
    unlocked: ["x2", "x11", "x12", "x5", "x6", "eleven_add"],
    skills,
    openErrorTags: { halving_remainder_error: 2 },
    zeroHintStreak: 3,
    bestZeroHintStreak: 6,
    recentLatencyMs: [4200, 3900, 4100, 3600, 3800, 4000, 3500, 3700, 3400, 3650],
    updatedAt: at,
  };
}
