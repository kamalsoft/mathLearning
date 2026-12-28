import { describe, expect, it } from "vitest";
import { diagnoseMul1, placeName } from "@/lib/diagnosis";

const spec = { kind: "mul1" as const, skill: "x2" as const, a: 41523 }; // 83046

describe("diagnoseMul1", () => {
  it("returns the correct columns", () => {
    expect(diagnoseMul1(spec, "83046").columns.map((c) => c.digitOut)).toEqual([6, 4, 0, 3, 8]);
  });

  it("finds the first column whose digit differs", () => {
    expect(diagnoseMul1(spec, "83056").firstWrong).toBe(1);
    expect(diagnoseMul1(spec, "93046").firstWrong).toBe(4);
  });

  it("reports null when the entry matches every column (no mismatch to diagnose)", () => {
    expect(diagnoseMul1(spec, "83046").firstWrong).toBeNull();
    expect(diagnoseMul1(spec, "083046").firstWrong).toBeNull();
  });

  it("flags extra digits beyond the product's columns", () => {
    const d = diagnoseMul1(spec, "183046");
    expect(d.firstWrong).toBe(5);
    expect(d.firstWrong!).toBeGreaterThanOrEqual(d.columns.length);
  });

  it("returns null for a non-numeric entry", () => {
    expect(diagnoseMul1(spec, "").firstWrong).toBeNull();
    expect(diagnoseMul1(spec, "abc").firstWrong).toBeNull();
  });
});

describe("placeName", () => {
  it("names places and falls back past the table", () => {
    expect(placeName(0)).toBe("units");
    expect(placeName(1)).toBe("tens");
    expect(placeName(9)).toBe("place 10");
  });
});
