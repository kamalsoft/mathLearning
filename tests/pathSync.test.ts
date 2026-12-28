import { describe, expect, it } from "vitest";
import { reduceProgress } from "@/lib/progress";
import { initialState } from "@/lib/state";
import { canAdvance, DEFAULT_RULES } from "@/lib/rules";
import { DEFAULT_PATH, type PathConfig } from "@/lib/path";
import { emptyProgress, isMastered, nextSkill, stageFor, type SkillId } from "@/lib/skills";
import type { AnswerInput, LearnerState, ReduceEvent } from "@/core/types";

const NOW = "2026-12-28T10:00:00.000Z";

// Stage 1 with x11 and x12 swapped: under this path the skill after x2 is x12, not x11.
const custom: PathConfig = { ...DEFAULT_PATH, stages: { ...DEFAULT_PATH.stages, "1": ["x2", "x12", "x11", ...DEFAULT_PATH.stages["1"].slice(2).filter((s) => s !== "x12")] } };

// x2 mastered: 25 attempts, last 20 all correct, and it is the only unlocked skill.
function masteredX2(): LearnerState {
  const s = initialState(new Date(NOW));
  const p = { ...emptyProgress(), attempts: 25, correct: 25, last20: Array<boolean>(20).fill(true) };
  return { ...s, skills: { ...s.skills, x2: p }, unlocked: ["x2"], activeSkill: "x2" };
}

const answer: AnswerInput = { spec: { kind: "mul1", skill: "x2", a: 13579 } as AnswerInput["spec"], submitted: "", hintsUsed: 0, latencyMs: 4000, mod9Confirmed: false };

function correctAnswer(state: LearnerState, path?: PathConfig): ReduceEvent {
  const ev: ReduceEvent = { state, input: answer, grade: { correct: true, expected: "", errorTag: null }, now: NOW, rules: DEFAULT_RULES, path };
  return reduceProgress(ev, DEFAULT_RULES, path);
}

describe("path sync: browser reducer matches the server gate", () => {
  it("the custom path unlocks the skill that canAdvance and nextSkill agree on", () => {
    const before = masteredX2();
    const after = correctAnswer(before, custom).state;
    expect(isMastered(after.skills.x2)).toBe(true);
    expect(nextSkill("x2", custom)).toBe("x12");
    expect(after.unlocked).toContain("x12");
    expect(after.unlocked).not.toContain("x11");
    expect(canAdvance({ ...after, unlocked: ["x2"] }, stageFor("x2", custom), DEFAULT_RULES, custom).allowed).toBe(true);
  });

  it("without a path the reducer still uses the default order", () => {
    const after = correctAnswer(masteredX2()).state;
    expect(after.unlocked).toContain("x11" as SkillId);
    expect(after.unlocked).not.toContain("x12");
  });
});
