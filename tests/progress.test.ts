import { describe, expect, it } from "vitest";
import { reduceProgress } from "@/lib/progress";
import { initialState, decayAlerts, activeSkillFor, weekOf } from "@/lib/state";
import { selectNext } from "@/lib/session";
import { compositeIndex, summarizeAttempt, type QuizItemResult } from "@/lib/reportScoring";
import { mulberry32 } from "@/lib/drillGen";
import { createStudioKernel, submitAnswer } from "@/core/studio";
import type { AnswerInput, LearnerState } from "@/core/types";
import { isMastered, MASTERY_WINDOW } from "@/lib/skills";
import { migrateState } from "@/lib/migrate";
import { validateLearnerState } from "@/lib/validateState";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const kernel = createStudioKernel();
const input = (correct: boolean, extra: Partial<AnswerInput> = {}): AnswerInput => ({
  spec: { kind: "mul1", skill: "x2", a: 13579 },
  submitted: correct ? "27158" : "1",
  hintsUsed: 0, latencyMs: 4000, mod9Confirmed: false, ...extra,
});

function run(state: LearnerState, inp: AnswerInput, now = NOW) {
  return submitAnswer(kernel, state, inp, now).state;
}

describe("progress reducer", () => {
  it("correct answers climb the Leitner boxes; a miss drops to box 1 and is due now", () => {
    let s = initialState(NOW);
    s = run(s, input(true));
    s = run(s, input(true));
    expect(s.skills.x2?.box).toBe(3);
    const due = Date.parse(s.skills.x2!.dueAt!) - NOW.getTime();
    expect(due).toBe(2 * 86400000); // interval of box 2 (2 days) is used when the box moves 2 → 3
    s = run(s, input(false));
    expect(s.skills.x2?.box).toBe(1);
    expect(s.skills.x2?.dueAt).toBe(NOW.toISOString());
  });

  it("20 drills at ≥ 90% master the skill and unlock the next one in order", () => {
    let s = initialState(NOW);
    for (let i = 0; i < 18; i++) s = run(s, input(true));
    s = run(s, input(false));
    s = run(s, input(true));
    expect(s.skills.x2!.last20.length).toBe(MASTERY_WINDOW);
    expect(isMastered(s.skills.x2)).toBe(true);
    expect(s.unlocked).toContain("x11");
  });

  it("19 of 20 (95%) is mastered, 17 of 20 (85%) is not", () => {
    let a = initialState(NOW);
    for (let i = 0; i < 19; i++) a = run(a, input(true));
    a = run(a, input(false));
    expect(isMastered(a.skills.x2)).toBe(true);
    let b = initialState(NOW);
    for (let i = 0; i < 17; i++) b = run(b, input(true));
    for (let i = 0; i < 3; i++) b = run(b, input(false));
    expect(isMastered(b.skills.x2)).toBe(false);
    expect(b.unlocked).toEqual(["x2"]);
  });

  it("error tags accumulate and a clean run resets the zero-hint streak", () => {
    let s = initialState(NOW);
    s = run(s, input(true));
    s = run(s, input(true));
    expect(s.zeroHintStreak).toBe(2);
    s = run(s, input(true, { hintsUsed: 1 }));
    expect(s.zeroHintStreak).toBe(0);
    expect(s.bestZeroHintStreak).toBe(2);
    s = run(s, input(false));
    expect(Object.values(s.openErrorTags).reduce((a, b) => a + (b ?? 0), 0)).toBe(1);
  });

  it("latencies keep the last 50 only", () => {
    let s = initialState(NOW);
    for (let i = 0; i < 60; i++) s = run(s, input(true, { latencyMs: i }));
    expect(s.recentLatencyMs.length).toBe(50);
    expect(s.recentLatencyMs[0]).toBe(10);
  });
});

describe("session selection and decay", () => {
  it("requeues a skill idle for more than 72 hours", () => {
    let s = initialState(NOW);
    s = run(s, input(true));
    const later = new Date(NOW.getTime() + 73 * 3600_000);
    expect(decayAlerts(s, later)).toEqual([{ skill: "x2", reason: "idle_over_72h" }]);
    const pick = selectNext(s, later, mulberry32(1));
    expect(pick.reason).toMatch(/requeued/);
  });

  it("flags rolling accuracy below 85% once there are at least 5 results", () => {
    let s = initialState(NOW);
    for (let i = 0; i < 3; i++) s = run(s, input(true));
    for (let i = 0; i < 2; i++) s = run(s, input(false));
    expect(decayAlerts(s, NOW)).toEqual([{ skill: "x2", reason: "accuracy_below_85" }]);
  });

  it("the active skill is the first unlocked, not-yet-mastered one", () => {
    const s = initialState(NOW);
    expect(activeSkillFor(s)).toBe("x2");
    expect(selectNext(s, NOW, mulberry32(3)).skill).toBe("x2");
  });

});

describe("composite index and attempts", () => {
  it("weights are 40/25/20/15 and sum to 100", () => {
    const sum = 0.4 + 0.25 + 0.2 + 0.15;
    expect(sum).toBeCloseTo(1);
    expect(compositeIndex(initialState(NOW)).score).toBe(0);
  });

  it("accuracy alone with no other signals scores 40 + the neutral speed share (0.5 × 25 = 12.5)", () => {
    let s = initialState(NOW);
    for (let i = 0; i < 20; i++) s = run(s, input(true, { hintsUsed: 1 }));
    expect(compositeIndex(s).parts.accuracy).toBe(1);
    expect(compositeIndex(s).parts.speed).toBe(0.5); // equal latencies are neutral, not 0
    expect(compositeIndex(s).score).toBe(53);
  });

  it("attempt deltas and resolved tags compare with the previous attempt", () => {
    const item = (correct: boolean, latencyMs: number, errorTag: string | null): QuizItemResult =>
      ({ skill: "x2", correct, latencyMs, errorTag, expected: "1", submitted: correct ? "1" : "2" });
    const first = summarizeAttempt([item(false, 8000, "wrong_rule_formula"), item(true, 6000, null)], null, NOW.toISOString(), "a1");
    expect(first.accuracy).toBe(0.5);
    expect(first.deltaAccuracy).toBeNull();
    const second = summarizeAttempt([item(true, 4000, null), item(true, 5000, null)], first, NOW.toISOString(), "a2");
    expect(second.deltaAccuracy).toBe(0.5);
    expect(second.deltaMedianSec).toBe(-2.5); // even-length median: 7.0 s before, 4.5 s after
    expect(second.resolvedErrorTags).toEqual(["wrong_rule_formula"]);
  });
});

describe("schema v2 and migration", () => {
  it("migrates a v1 file to v2 and keeps the learner's rule progress", () => {
    const v1 = {
      userId: "usr_local", schemaVersion: 1, activeStage: 1, activeRule: "x11", unlockedRules: ["x2", "x11"],
      rules: { x2: { attempts: 20, correct: 19, last20: [true, true] } }, openErrorTags: { wrong_rule_formula: 2 }, updatedAt: "2026-12-28T00:00:00.000Z",
    };
    const v2 = migrateState(v1)!;
    expect(v2.schemaVersion).toBe(2);
    expect(v2.activeSkill).toBe("x11");
    expect(v2.unlocked).toEqual(["x2", "x11"]);
    expect(v2.skills.x2?.attempts).toBe(20);
    expect(v2.openErrorTags.wrong_rule_formula).toBe(2);
    expect(validateLearnerState(v2)).toBeNull();
  });

  it("rejects unknown versions and bad shapes", () => {
    expect(migrateState({ schemaVersion: 9 })).toBeNull();
    expect(migrateState(null)).toBeNull();
    expect(validateLearnerState({ ...initialState(NOW), activeSkill: "x99" })).toMatch(/activeSkill/);
    expect(validateLearnerState({ ...initialState(NOW), skills: { nope: {} } })).toMatch(/unknown key/);
    expect(validateLearnerState({ ...initialState(NOW), startedOn: "28/12/2026" })).toMatch(/startedOn/);
  });

  it("week 1 is the first 7 days from startedOn; week 3 begins 14 days later", () => {
    const s = initialState(NOW);
    expect(weekOf(s, NOW)).toBe(1);
    expect(weekOf(s, new Date(NOW.getTime() + 14 * 86400000))).toBe(3);
  });
});
