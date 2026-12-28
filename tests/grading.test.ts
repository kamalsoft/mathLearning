import { describe, expect, it } from "vitest";
import { expectedAnswer, gradeAnswer, classifyError } from "@/lib/grading";
import type { DrillSpec } from "@/core/types";

const x2: DrillSpec = { kind: "mul1", skill: "x2", a: 15 };

describe("expected answers", () => {
  it("covers every skill family", () => {
    expect(expectedAnswer({ kind: "mul1", skill: "x9", a: 413 })).toBe("3717");
    expect(expectedAnswer({ kind: "mulk", skill: "x125", a: 8 })).toBe("1000");
    expect(expectedAnswer({ kind: "add", skill: "eleven_add", addends: [10, 20, 30] })).toBe("60");
    expect(expectedAnswer({ kind: "mod9", skill: "mod9", a: 12, b: 34, claimed: 480 })).toBe("pass");
    expect(expectedAnswer({ kind: "mod9", skill: "mod9", a: 12, b: 34, claimed: 481 })).toBe("fail");
    expect(expectedAnswer({ kind: "ut", skill: "ut_2x2", a: 23, b: 45 })).toBe("1035");
    expect(expectedAnswer({ kind: "div", skill: "div_1digit", dividend: 8413, divisor: 7 })).toBe("1201 r 6");
    expect(expectedAnswer({ kind: "square", skill: "square", a: 75 })).toBe("5625");
    expect(expectedAnswer({ kind: "complement", skill: "complement", x: 37, digits: 2 })).toBe("63");
  });
});

describe("grading accepts reasonable input forms", () => {
  it("numbers with commas, spaces and underscores", () => {
    expect(gradeAnswer({ kind: "ut", skill: "ut_4x3", a: 4827, b: 396 }, "1,911,492").correct).toBe(true);
    expect(gradeAnswer({ kind: "ut", skill: "ut_4x3", a: 4827, b: 396 }, "1 911 492").correct).toBe(true);
  });

  it("division accepts 'q r r', 'q, r' and 'q r' forms", () => {
    const spec: DrillSpec = { kind: "div", skill: "div_1digit", dividend: 5000, divisor: 9 };
    expect(gradeAnswer(spec, "555 r 5").correct).toBe(true);
    expect(gradeAnswer(spec, "555, 5").correct).toBe(true);
    expect(gradeAnswer(spec, "555 5").correct).toBe(true);
    expect(gradeAnswer(spec, "556 r 5").correct).toBe(false);
  });

  it("mod-9 verdict accepts pass/fail and yes/no", () => {
    const spec: DrillSpec = { kind: "mod9", skill: "mod9", a: 12, b: 34, claimed: 480 };
    expect(gradeAnswer(spec, "Pass").correct).toBe(true);
    expect(gradeAnswer(spec, "yes").correct).toBe(true);
    expect(gradeAnswer(spec, "fail").correct).toBe(false);
  });

  it("non-numeric text is simply wrong", () => {
    expect(gradeAnswer(x2, "abc").correct).toBe(false);
    expect(gradeAnswer(x2, "").correct).toBe(false);
  });
});

describe("error-tag classification", () => {
  it("±5 in a column → missed_odd_plus_5", () => {
    // 15 × 2 = 30; answer 35 is off by 5 in the units column
    expect(classifyError(x2, "35", "30")).toBe("missed_odd_plus_5");
  });

  it("±1 in a column → halving_remainder_error", () => {
    expect(classifyError(x2, "31", "30")).toBe("halving_remainder_error");
  });

  it("answer shifted by a place → neighbor_misalignment", () => {
    expect(classifyError(x2, "3", "30")).toBe("neighbor_misalignment");
    expect(classifyError(x2, "300", "30")).toBe("neighbor_misalignment");
  });

  it("other mismatches → wrong_rule_formula", () => {
    expect(classifyError(x2, "47", "30")).toBe("wrong_rule_formula");
  });

  it("UT and squares → ut_pair_window_error; mod9 → digit_sum_mismatch; division off by one quotient → halving", () => {
    expect(classifyError({ kind: "ut", skill: "ut_2x2", a: 23, b: 45 }, "1000", "1035")).toBe("ut_pair_window_error");
    expect(classifyError({ kind: "square", skill: "square", a: 75 }, "5600", "5625")).toBe("ut_pair_window_error");
    expect(classifyError({ kind: "mod9", skill: "mod9", a: 1, b: 1, claimed: 2 }, "pass", "fail")).toBe("digit_sum_mismatch");
    expect(classifyError({ kind: "div", skill: "div_1digit", dividend: 5000, divisor: 9 }, "556 r 5", "555 r 5")).toBe("halving_remainder_error");
  });

  it("a wrong answer always carries a tag, a right answer never does", () => {
    expect(gradeAnswer(x2, "30")).toEqual({ correct: true, expected: "30", errorTag: null });
    expect(gradeAnswer(x2, "31").errorTag).not.toBeNull();
  });
});
