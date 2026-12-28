import { describe, expect, it } from "vitest";
import { exampleFor, HOUR_MS, hourIndex } from "@/lib/hourlyExample";
import { walkthroughSteps } from "@/lib/walkthrough";
import { STAGE1_RULE_IDS, multiplyStage1 } from "@/lib/stage1Rules";

const T0 = Date.UTC(2026, 11, 28, 9, 0, 0);

describe("hourly worked example", () => {
  it("the same hour gives the same example (any minute inside the hour)", () => {
    const a = exampleFor(new Date(T0), "x2");
    const b = exampleFor(new Date(T0 + 59 * 60_000 + 59_000), "x2");
    expect(hourIndex(T0 + 59 * 60_000)).toBe(hourIndex(T0));
    expect(b.multiplicand).toBe(a.multiplicand);
    expect(b.zeroPrefixed).toBe(a.zeroPrefixed);
    expect(b.answer).toBe(a.answer);
  });

  it("a different hour gives a different example for three hours in a row", () => {
    const values = [0, 1, 2].map((h) => exampleFor(new Date(T0 + h * HOUR_MS), "x2").multiplicand);
    expect(new Set(values).size).toBe(3);
  });

  it("the answer comes from the Stage 1 engine and the leading 0 is prepended", () => {
    const ex = exampleFor(new Date(T0), "x9", 5);
    expect(ex.multiplicand).toBeGreaterThanOrEqual(10000);
    expect(ex.multiplicand).toBeLessThan(100000);
    expect(ex.zeroPrefixed).toBe("0" + ex.multiplicand);
    expect(ex.answer).toBe(ex.multiplicand * 9);
  });
});

describe("walkthrough steps (pure)", () => {
  it("413 × 2 runs 0413 right to left with the expected values", () => {
    const steps = walkthroughSteps("x2", 413);
    expect(steps.map((s) => s.digit)).toEqual([3, 1, 4, 0]);
    expect(steps.map((s) => s.neighbour)).toEqual([null, 3, 1, 4]);
    expect(steps.map((s) => kindOf(s))).toEqual(["right", "middle", "middle", "leading"]);
    expect(steps.map((s) => s.write)).toEqual([6, 2, 8, 0]);
    expect(steps.map((s) => s.carry)).toEqual([0, 0, 0, 0]);
    expect(steps[0].say).toContain("Take the digit 3");
    expect(steps[2].say).toContain("2 × 4 = 8");
    expect(steps.at(-1)!.write).toBe(0);
  });

  it.each(STAGE1_RULE_IDS)("%s: last written digits spell the engine answer for 3-digit numbers", (id) => {
    for (let n = 100; n <= 999; n += 7) {
      const steps = walkthroughSteps(id, n);
      const written = steps.map((s) => s.write).reverse().join("").replace(/^0+(?=\d)/, "");
      expect(Number(written), `${id} × ${n}`).toBe(multiplyStage1(id, n).answer);
    }
  });
});

function kindOf(s: { kind: string }) { return s.kind; }
