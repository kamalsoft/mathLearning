import { describe, expect, it } from "vitest";
import { sprintSummary } from "@/lib/sprint";
import { gradeAnswer } from "@/lib/grading";
import type { DrillSpec } from "@/core/types";

describe("sprintSummary", () => {
  it("returns zeros for an empty sprint", () => {
    expect(sprintSummary([])).toEqual({ answered: 0, correct: 0, accuracy: 0, avgSec: 0 });
  });

  it("counts correct answers, accuracy and average seconds", () => {
    const s = sprintSummary([
      { correct: true, latencyMs: 2000 },
      { correct: false, latencyMs: 4000 },
      { correct: true, latencyMs: 3000 },
      { correct: true, latencyMs: 3000 },
    ]);
    expect(s).toEqual({ answered: 4, correct: 3, accuracy: 0.75, avgSec: 3 });
  });

  it("rounds the average to one decimal place", () => {
    expect(sprintSummary([{ correct: true, latencyMs: 1000 }, { correct: true, latencyMs: 2000 }, { correct: true, latencyMs: 2000 }]).avgSec).toBe(1.7);
  });
});

describe("sprint grading uses gradeAnswer", () => {
  it("grades a ×2 item the same way the drills do", () => {
    const spec: DrillSpec = { kind: "mul1", skill: "x2", a: 13579 };
    expect(gradeAnswer(spec, "27158").correct).toBe(true);
    expect(gradeAnswer(spec, "27159").correct).toBe(false);
  });
});
