import { describe, expect, it } from "vitest";
import { generateSpec, mulberry32 } from "@/lib/drillGen";
import { validateSpec } from "@/lib/validateSpec";
import { expectedAnswer } from "@/lib/grading";
import { SKILL_ORDER } from "@/lib/skills";
import { buildSteps } from "@/lib/traceSteps";

describe("drill generators", () => {
  it("every skill produces specs that pass validation and have an expected answer", () => {
    const rng = mulberry32(7);
    for (const skill of SKILL_ORDER) {
      for (let i = 0; i < 40; i++) {
        const spec = validateSpec(generateSpec(skill, rng));
        expect(spec.skill).toBe(skill);
        expect(expectedAnswer(spec).length).toBeGreaterThan(0);
      }
    }
  });

  it("is deterministic for a given seed", () => {
    const a = Array.from({ length: 10 }, (_, i) => generateSpec("ut_3x2", mulberry32(100 + i)));
    const b = Array.from({ length: 10 }, (_, i) => generateSpec("ut_3x2", mulberry32(100 + i)));
    expect(a).toEqual(b);
  });

  it("every spec has a walkthrough that ends with its answer", () => {
    const rng = mulberry32(11);
    for (const skill of SKILL_ORDER) {
      const spec = generateSpec(skill, rng);
      const steps = buildSteps(spec);
      expect(steps.length, skill).toBeGreaterThan(1);
      expect(steps.at(-1)!.title.startsWith("Answer") || steps.at(-1)!.title.startsWith("Digit") || steps.at(-1)!.title.startsWith("Digit rule"), skill).toBe(true);
    }
  });
});

describe("spec validation at the trust boundary", () => {
  it("rejects out-of-range specs", () => {
    expect(() => validateSpec({ kind: "ut", skill: "ut_2x2", a: 5, b: 50 })).toThrow(RangeError);
    expect(() => validateSpec({ kind: "div", skill: "div_1digit", dividend: 10, divisor: 1 })).toThrow(RangeError);
    expect(() => validateSpec({ kind: "complement", skill: "complement", x: 100, digits: 2 })).toThrow(RangeError);
    expect(() => validateSpec({ kind: "add", skill: "eleven_add", addends: [1] })).toThrow(RangeError);
  });
});
