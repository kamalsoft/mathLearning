import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/state";
import { STAGE1_RULE_IDS } from "@/lib/stage1Rules";
import { assignmentLevel, assignmentSkills, buildAssignment, gradeSubmission } from "@/lib/assignments";
import { AssignmentError } from "@/lib/assignmentTypes";
import { createStudioKernel } from "@/core/studio";
import type { LearnerState } from "@/core/types";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const withUnlocked = (unlocked: LearnerState["unlocked"], extra: Partial<LearnerState> = {}): LearnerState => ({
  ...initialState(NOW), unlocked, activeSkill: unlocked[unlocked.length - 1], ...extra,
});

describe("assignmentLevel / assignmentSkills", () => {
  it("stage 1 only gives level 1 and the stage 1 skill", () => {
    const s = initialState(NOW);
    expect(assignmentLevel(s)).toBe(1);
    expect(assignmentSkills(s)).toEqual(["x2"]);
  });

  it("an unlocked stage 3 skill gives level 3", () => {
    const s = withUnlocked([...STAGE1_RULE_IDS, "eleven_add", "mod9", "ut_2x2"]);
    expect(assignmentLevel(s)).toBe(3);
    expect(assignmentSkills(s)).toEqual(["ut_2x2"]);
  });

  it("includes unlocked skills linked to an open error tag", () => {
    const s = withUnlocked(["x2", "x5", "eleven_add"], { openErrorTags: { missed_odd_plus_5: 1 } });
    expect(assignmentLevel(s)).toBe(2);
    expect(assignmentSkills(s)).toEqual(["x5", "eleven_add"]);
  });

  it("ignores error tags whose skills are not unlocked, and tags with a zero count", () => {
    const locked = withUnlocked(["x2", "eleven_add"], { openErrorTags: { ut_pair_window_error: 3 } });
    expect(assignmentSkills(locked)).toEqual(["eleven_add"]);
    const zero = withUnlocked(["x2", "x5", "eleven_add"], { openErrorTags: { missed_odd_plus_5: 0 } });
    expect(assignmentSkills(zero)).toEqual(["eleven_add"]);
  });
});

describe("buildAssignment", () => {
  const state = withUnlocked(["x2", "x11", "x12"]);

  it("defaults to 12 items with 1-based numbering and a title", () => {
    const a = buildAssignment({ state, seed: 7, now: NOW });
    expect(a.items).toHaveLength(12);
    expect(a.items.map((i) => i.n)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(a.title).toBe("Assignment · Stage 1 · 12 items");
    expect(a.createdAt).toBe(NOW.toISOString());
    expect(a.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("accepts counts 1 and 30 and rejects 0, 31 and non-integers", () => {
    expect(buildAssignment({ state, count: 1, seed: 1, now: NOW }).items).toHaveLength(1);
    expect(buildAssignment({ state, count: 30, seed: 1, now: NOW }).items).toHaveLength(30);
    expect(() => buildAssignment({ state, count: 0, seed: 1, now: NOW })).toThrow(RangeError);
    expect(() => buildAssignment({ state, count: 31, seed: 1, now: NOW })).toThrow(RangeError);
    expect(() => buildAssignment({ state, count: 2.5, seed: 1, now: NOW })).toThrow(RangeError);
  });

  it("is deterministic for a seed and varies between seeds", () => {
    const kernel = createStudioKernel();
    const a = buildAssignment({ state, seed: 42, kernel, now: NOW }).items;
    const b = buildAssignment({ state, seed: 42, kernel, now: NOW }).items;
    const c = buildAssignment({ state, seed: 43, kernel, now: NOW }).items;
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it("uses every assignment skill and orders items from easy to complex (BUG-010)", () => {
    const multi = withUnlocked(["x2", "x11", "x12"]);
    const a = buildAssignment({ state: multi, count: 6, seed: 3, now: NOW });
    expect(new Set(a.items.map((i) => i.skill))).toEqual(new Set(["x2", "x11", "x12"]));
    const digits = a.items.map((i) => i.prompt.replace(/\D/g, "").length);
    expect(digits).toEqual([...digits].sort((x, y) => x - y));
    expect(a.items.map((i) => i.n)).toEqual([1, 2, 3, 4, 5, 6]);
    const x2 = a.items.find((i) => i.skill === "x2");
    expect(x2?.answer).toBe(String(Number(x2?.prompt.split(" ")[0]) * 2));
  });
});

describe("gradeSubmission", () => {
  const assignment = buildAssignment({ state: withUnlocked(["x2"]), count: 5, seed: 11, now: NOW });

  it("counts correct answers and reports a 100% score when all are right", () => {
    const g = gradeSubmission(assignment, assignment.items.map((i) => ({ n: i.n, submitted: i.answer })));
    expect(g).toMatchObject({ score: 5, total: 5, percent: 100 });
    expect(g.perItem.every((r) => r.correct && r.errorTag === null)).toBe(true);
  });

  it("treats missing answers as unanswered with submitted empty and no error tag", () => {
    const g = gradeSubmission(assignment, [{ n: 1, submitted: assignment.items[0].answer }]);
    expect(g).toMatchObject({ score: 1, total: 5, percent: 20 });
    expect(g.perItem[1]).toMatchObject({ n: 2, submitted: "", correct: false, errorTag: null });
  });

  it("marks a wrong answer as incorrect", () => {
    const wrong = String(Number(assignment.items[0].answer) + 1);
    const g = gradeSubmission(assignment, [{ n: 1, submitted: wrong }]);
    expect(g.perItem[0].correct).toBe(false);
    expect(g.perItem[0].expected).toBe(assignment.items[0].answer);
  });

  it("rejects duplicate and unknown item numbers with a typed error", () => {
    expect(() => gradeSubmission(assignment, [{ n: 1, submitted: "1" }, { n: 1, submitted: "2" }])).toThrow(AssignmentError);
    expect(() => gradeSubmission(assignment, [{ n: 99, submitted: "1" }])).toThrow(AssignmentError);
  });
});
