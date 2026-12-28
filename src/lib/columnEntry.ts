import type { DrillSpec } from "@/core/types";
import { multiplyStage1, type ColumnTrace } from "./stage1Rules";

type Mul1Spec = Extract<DrillSpec, { kind: "mul1" }>;

// Product columns, right → left, trimmed to the digits of the answer (no leading zeros).
// shortcut: the answer's own digit count is the column count, so a pending carry in the
// leading 0 column is kept only when it produces a non-zero digit.
export function stage1Columns(spec: Mul1Spec): ColumnTrace[] {
  const t = multiplyStage1(spec.skill, spec.a);
  return t.columns.slice(0, String(t.answer).length);
}

export function columnExpectations(spec: Mul1Spec): number[] {
  return stage1Columns(spec).map((c) => c.digitOut);
}

export function checkColumn(expectedDigit: number, entered: string): boolean {
  return /^\d$/.test(entered) && Number(entered) === expectedDigit;
}

// Index (0 = units) of the first column whose entered digit differs from the expected digit.
export function firstWrongColumn(entries: { expected: number; entered: string }[]): number | null {
  const i = entries.findIndex((e) => !checkColumn(e.expected, e.entered));
  return i === -1 ? null : i;
}

// Digits are given right → left; returns the number as a string, leading zeros removed.
export function assembleAnswer(digitsRightToLeft: string[]): string {
  return digitsRightToLeft.join("").split("").reverse().join("").replace(/^0+(?=\d)/, "");
}
