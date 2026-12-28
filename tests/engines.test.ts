import { describe, expect, it } from "vitest";
import { elevenRule, addColumns, mod9, mod9Passes, digitSum } from "@/lib/stage2";
import { utMultiply } from "@/lib/utMethod";
import { divideWorking } from "@/lib/division";
import { squareParts } from "@/lib/squares";
import { factorTrick, complementDigits } from "@/lib/stage5";
import { mulberry32 } from "@/lib/drillGen";

const rng = mulberry32(2026);
const rand = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

describe("Stage 2: Eleven Rule and mod 9", () => {
  it("total = ticks × 11 + remainder equals the plain sum", () => {
    for (let t = 0; t < 300; t++) {
      const ds = Array.from({ length: rand(1, 8) }, () => rand(0, 9));
      const e = elevenRule(ds);
      expect(e.total).toBe(ds.reduce((a, b) => a + b, 0));
      expect(e.remainder).toBeLessThan(11);
    }
  });

  it("column addition equals the sum for random addends", () => {
    for (let t = 0; t < 300; t++) {
      const xs = Array.from({ length: rand(2, 5) }, () => rand(0, 99999));
      expect(addColumns(xs).answer).toBe(xs.reduce((a, b) => a + b, 0));
    }
  });

  it("mod 9 catches a ±1 slip, and misses a transposition (the stated limit)", () => {
    expect(mod9Passes(12, 34, 408)).toBe(true);
    expect(mod9Passes(12, 34, 480)).toBe(true);
    expect(mod9Passes(12, 34, 409)).toBe(false);
    expect(mod9(digitSum(999999))).toBe(0);
  });
});

describe("Stage 3: UT multiplication", () => {
  it.each([[10, 99, 10, 99], [100, 999, 10, 99], [1000, 9999, 100, 999]] as const)(
    "matches a×b for random %i–%i × %i–%i",
    (aLo, aHi, bLo, bHi) => {
      for (let t = 0; t < 300; t++) {
        const a = rand(aLo, aHi);
        const b = rand(bLo, bHi);
        expect(utMultiply(a, b).answer, `${a}×${b}`).toBe(a * b);
      }
    },
  );

  it("lists pairs outside → inside in each column", () => {
    const cols = utMultiply(23, 45).columns;
    expect(cols[0].pairs.map((p) => [p.a, p.b])).toEqual([[3, 5]]);
    expect(cols[1].pairs.map((p) => [p.a, p.b])).toEqual([[2, 5], [3, 4]]);
  });
});

describe("Stage 4: division and squares", () => {
  it("working-figure division matches floor and remainder, and every NT check holds", () => {
    for (let t = 0; t < 300; t++) {
      const n = rand(0, 999999);
      const d = rand(2, 9);
      const r = divideWorking(n, d);
      expect(r.quotient).toBe(Math.floor(n / d));
      expect(r.remainder).toBe(n % d);
      expect(r.steps.every((s) => s.check)).toBe(true);
    }
  });

  it("(a+b)² split and the ends-in-5 route both equal n²", () => {
    for (let n = 0; n <= 999; n++) {
      const p = squareParts(n);
      expect(p.total, `${n}²`).toBe(n * n);
      if (p.fiveRoute) expect(p.fiveRoute.total).toBe(n * n);
    }
  });

  it("rejects negative input", () => {
    expect(() => divideWorking(-1, 3)).toThrow(RangeError);
    expect(() => divideWorking(10, 1)).toThrow(RangeError);
    expect(() => squareParts(-2)).toThrow(RangeError);
  });
});

describe("Stage 5: factoring and complements", () => {
  it("×25 = ÷4 ×100 and ×125 = ÷8 ×1000 equal arithmetic", () => {
    for (let n = 0; n <= 9999; n += 7) {
      expect(factorTrick(n, 25).total).toBe(25 * n);
      expect(factorTrick(n, 125).total).toBe(125 * n);
    }
  });

  it("complement digit rule equals 10ᵏ − x for every x", () => {
    for (let x = 1; x <= 99; x++) expect(complementDigits(x, 2).total).toBe(100 - x);
    for (let x = 1; x <= 999; x++) expect(complementDigits(x, 3).total).toBe(1000 - x);
  });

  it("the digit rule writes 10 − d for the last non-zero digit and 9 − d to its left", () => {
    const c = complementDigits(105, 3);
    expect(c.rule.map((r) => r.written)).toEqual([8, 9, 5]);
    expect(complementDigits(37, 2).rule.map((r) => r.written)).toEqual([6, 3]);
  });
});
