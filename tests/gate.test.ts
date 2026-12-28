import { describe, expect, it } from "vitest";
import { reduceProgress } from "@/lib/progress";
import { initialState } from "@/lib/state";
import { canAdvance, DEFAULT_RULES, type RulesConfig } from "@/lib/rules";
import { isMastered } from "@/lib/skills";
import type { AnswerInput, LearnerState, ReduceEvent } from "@/core/types";

const NOW = "2026-12-28T10:00:00.000Z";
const input = (skill: AnswerInput["spec"]["skill"] = "x2"): AnswerInput => ({
  spec: { kind: "mul1", skill: "x2", a: 13579 } as AnswerInput["spec"], submitted: "", hintsUsed: 0, latencyMs: 4000, mod9Confirmed: false,
});

// Feeds graded answers through the real reducer, with the given rules.
function feed(start: LearnerState, outcomes: boolean[], rules?: RulesConfig): LearnerState {
  let s = start;
  for (const correct of outcomes) {
    const ev: ReduceEvent = { state: s, input: input(), grade: { correct, expected: "", errorTag: null }, now: NOW, rules };
    s = reduceProgress(ev, rules).state;
  }
  return s;
}

const withRules = (patch: Partial<RulesConfig["stages"][0]>, stage = 0): RulesConfig => {
  const stages = structuredClone(DEFAULT_RULES.stages);
  stages[stage] = { ...stages[stage], ...patch };
  return { ...DEFAULT_RULES, stages };
};

describe("strict gate", () => {
  it("defaults allow exactly what the base mastery rule allows", () => {
    const mastered = feed(initialState(new Date(NOW)), Array(20).fill(true));
    expect(canAdvance({ ...mastered, unlocked: ["x2"] }, 1, DEFAULT_RULES)).toEqual({ allowed: true, reasons: [] });
    expect(isMastered(mastered.skills.x2)).toBe(true);
    expect(mastered.unlocked).toContain("x11");
  });

  it("a minimum-attempts rule blocks the unlock and says how many drills are short", () => {
    const rules = withRules({ minAttemptsPerSkill: 30 });
    const s = feed(initialState(new Date(NOW)), Array(20).fill(true), rules);
    expect(isMastered(s.skills.x2)).toBe(true);
    expect(s.unlocked).toEqual(["x2"]);
    expect(canAdvance(s, 1, rules).reasons).toContain("10 drills short of 30 attempts for x2");
    const later = feed(s, Array(10).fill(true), rules);
    expect(later.unlocked).toContain("x11");
  });

  it("a stricter threshold reports the plain-English reason", () => {
    const rules = withRules({ masteryThreshold: 0.95 });
    const outcomes = [...Array(18).fill(true), false, false];
    const s = feed(initialState(new Date(NOW)), outcomes, rules);
    expect(isMastered(s.skills.x2)).toBe(true); // base rule (90%) passes, the admin rule (95%) does not
    expect(s.unlocked).toEqual(["x2"]);
    expect(canAdvance(s, 1, rules).reasons).toEqual(["x2: 18 of 20 recent drills correct (needs 95%)"]);
  });

  it("a wider window needs more history before a skill can pass", () => {
    const rules = withRules({ masteryWindow: 30, minAttemptsPerSkill: 1 });
    const s = feed(initialState(new Date(NOW)), Array(20).fill(true), rules);
    expect(canAdvance(s, 1, rules).reasons).toEqual(["x2: 10 more drills needed for the 30-drill window"]);
  });

  it("mod-9 rate rule applies to stage 2 mod-9 skills only", () => {
    const base = initialState(new Date(NOW));
    const s: LearnerState = {
      ...base,
      unlocked: [...base.unlocked, "eleven_add"],
      skills: { ...base.skills, eleven_add: { attempts: 20, correct: 20, last20: Array(20).fill(true), box: 1, dueAt: null, lastPracticedAt: null, mod9Checks: 12 } },
    };
    const rules = withRules({ modNineMinPercent: 80 }, 1);
    expect(canAdvance(s, 2, rules).reasons).toEqual(["mod-9 check rate 60% (needs 80%)"]);
    expect(canAdvance(s, 1, withRules({ modNineMinPercent: 80 }, 0)).reasons.some((r) => r.includes("mod-9"))).toBe(false);
  });

  it("open-error limit counts tags that map to the stage", () => {
    const s: LearnerState = { ...initialState(new Date(NOW)), openErrorTags: { wrong_rule_formula: 2, ut_pair_window_error: 5 } };
    const openReasons = (r: string[]) => r.filter((x) => x.includes("open error"));
    expect(openReasons(canAdvance(s, 1, withRules({ maxOpenErrorTagsPerStage: 0 })).reasons)).toEqual(["2 open errors in Stage 1 (max 0)"]);
    expect(openReasons(canAdvance(s, 3, withRules({ maxOpenErrorTagsPerStage: 4 }, 2)).reasons)).toEqual(["5 open errors in Stage 3 (max 4)"]);
    expect(openReasons(canAdvance(s, 1, DEFAULT_RULES).reasons)).toEqual([]);
  });
});
