import { describe, expect, it } from "vitest";
import { assembleAnswer, checkColumn, columnExpectations, firstWrongColumn } from "@/lib/columnEntry";
import { multiplyStage1 } from "@/lib/stage1Rules";

describe("columnExpectations", () => {
  it("x2 × 41523 = 83046, digits right → left", () => {
    expect(columnExpectations({ kind: "mul1", skill: "x2", a: 41523 })).toEqual([6, 4, 0, 3, 8]);
  });

  it("x11 × 99 = 1089 includes the carry column", () => {
    expect(columnExpectations({ kind: "mul1", skill: "x11", a: 99 })).toEqual([9, 8, 0, 1]);
  });

  it("drops the empty leading-zero column when there is no carry (10000 × 2 = 20000)", () => {
    expect(columnExpectations({ kind: "mul1", skill: "x2", a: 10000 })).toEqual([0, 0, 0, 0, 2]);
  });

  it.each(["x2", "x11", "x12", "x5", "x6", "x7", "x9", "x8", "x4", "x3"] as const)(
    "%s: assembled columns equal the product for sample inputs",
    (skill) => {
      for (const a of [0, 7, 99, 10000, 41523, 99999]) {
        const exp = columnExpectations({ kind: "mul1", skill, a });
        const trace = multiplyStage1(skill, a);
        expect(assembleAnswer(exp.map(String))).toBe(String(trace.answer));
      }
    },
  );
});

describe("checkColumn", () => {
  it("accepts only the exact single digit", () => {
    expect(checkColumn(4, "4")).toBe(true);
    expect(checkColumn(4, "5")).toBe(false);
    expect(checkColumn(4, "")).toBe(false);
    expect(checkColumn(4, "44")).toBe(false);
  });
});

describe("firstWrongColumn", () => {
  it("returns the index of the first mismatch, or null when all match", () => {
    expect(firstWrongColumn([{ expected: 6, entered: "6" }, { expected: 4, entered: "5" }, { expected: 0, entered: "1" }])).toBe(1);
    expect(firstWrongColumn([{ expected: 6, entered: "6" }])).toBeNull();
  });
});

describe("assembleAnswer", () => {
  it("builds the number from right-to-left digits and strips leading zeros", () => {
    expect(assembleAnswer(["6", "4", "0", "3", "8"])).toBe("83046");
    expect(assembleAnswer(["0", "0", "2"])).toBe("200");
    expect(assembleAnswer(["0"])).toBe("0");
  });
});
