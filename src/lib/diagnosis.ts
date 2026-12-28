import type { DrillSpec } from "@/core/types";
import type { ColumnTrace } from "./stage1Rules";
import { firstWrongColumn, stage1Columns } from "./columnEntry";

type Mul1Spec = Extract<DrillSpec, { kind: "mul1" }>;

const PLACES = ["units", "tens", "hundreds", "thousands", "ten-thousands", "hundred-thousands"];
export function placeName(i: number): string { return PLACES[i] ?? `place ${i + 1}`; }

export interface Mul1Diagnosis {
  columns: ColumnTrace[];        // correct product columns, right → left
  firstWrong: number | null;     // may be ≥ columns.length when the entry has extra digits; null when not a whole number
}

// Learning aid only: compares the learner's digits with the correct columns. Records nothing.
export function diagnoseMul1(spec: Mul1Spec, submitted: string): Mul1Diagnosis {
  const columns = stage1Columns(spec);
  const clean = submitted.replace(/[\s,_]/g, "");
  if (!/^\d+$/.test(clean)) return { columns, firstWrong: null };
  const typed = clean.split("").reverse();
  const n = Math.max(columns.length, typed.length);
  const entries = Array.from({ length: n }, (_, i) => ({
    expected: columns[i]?.digitOut ?? 0,   // beyond the product's digits the expected digit is 0
    entered: typed[i] ?? "0",              // a missing digit reads as a leading zero
  }));
  return { columns, firstWrong: firstWrongColumn(entries) };
}
