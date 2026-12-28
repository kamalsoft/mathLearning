import type { DrillSpec, ErrorTag, Grade } from "@/core/types";
import { STAGE1_RULES } from "./stage1Rules";
import { mod9Passes } from "./stage2";

export function expectedAnswer(spec: DrillSpec): string {
  switch (spec.kind) {
    case "mul1": return String(spec.a * STAGE1_RULES[spec.skill].k);
    case "mulk": return String(spec.a * (spec.skill === "x25" ? 25 : 125));
    case "add": return String(spec.addends.reduce((s, n) => s + n, 0));
    case "mod9": return mod9Passes(spec.a, spec.b, spec.claimed) ? "pass" : "fail";
    case "ut": return String(spec.a * spec.b);
    case "div": return `${Math.floor(spec.dividend / spec.divisor)} r ${spec.dividend % spec.divisor}`;
    case "square": return String(spec.a * spec.a);
    case "complement": return String(10 ** spec.digits - spec.x);
  }
}

// Accepts "q r 2", "q, 2", "q 2" etc. for division; "pass"/"fail" (or yes/no) for mod9.
function normalize(spec: DrillSpec, submitted: string): string {
  const s = submitted.trim().toLowerCase();
  if (spec.kind === "mod9") {
    if (["pass", "yes", "y", "ok"].includes(s)) return "pass";
    if (["fail", "no", "n"].includes(s)) return "fail";
    return s;
  }
  if (spec.kind === "div") {
    const nums = s.match(/\d+/g) ?? [];
    return nums.length === 2 ? `${Number(nums[0])} r ${Number(nums[1])}` : s;
  }
  // Allow spaces, commas and underscores as digit separators; anything else stays invalid.
  const clean = s.replace(/[\s,_]/g, "");
  return /^-?\d+$/.test(clean) ? String(Number(clean)) : s;
}

// Error-tag classification. Deterministic and explainable: one rule per tag.
export function classifyError(spec: DrillSpec, submitted: string, expected: string): ErrorTag {
  const got = normalize(spec, submitted);
  if (spec.kind === "mod9") return "digit_sum_mismatch";
  if (spec.kind === "ut" || spec.kind === "square") return "ut_pair_window_error";
  if (spec.kind === "div") {
    const q = Number(got.split(" ")[0]);
    const qe = Number(expected.split(" ")[0]);
    return Math.abs(q - qe) === 1 ? "halving_remainder_error" : "wrong_rule_formula";
  }
  const g = Number(got);
  const e = Number(expected);
  if (Number.isNaN(g)) return "wrong_rule_formula";
  if (Math.abs(g) === 10 * Math.abs(e) || (Math.abs(e) >= 10 && Math.abs(g) === Math.floor(Math.abs(e) / 10))) return "neighbor_misalignment";
  // Compare digit by digit (right-aligned): all differences ±5 → missed odd +5; all ±1 → halving slip.
  const a = String(Math.abs(e)).padStart(String(Math.abs(g)).length, "0").split("").map(Number);
  const b = String(Math.abs(g)).padStart(a.length, "0").split("").map(Number);
  const diffs = a.map((d, i) => Math.abs(d - b[i])).filter((x) => x !== 0);
  if (diffs.length > 0 && diffs.every((x) => x === 5)) return "missed_odd_plus_5";
  if (diffs.length > 0 && diffs.every((x) => x === 1)) return "halving_remainder_error";
  return "wrong_rule_formula";
}

export function gradeAnswer(spec: DrillSpec, submitted: string): Grade {
  const expected = expectedAnswer(spec);
  // An empty submission is a skipped item, not a wrong rule: wrong, but no error tag.
  if (submitted.trim() === "") return { correct: false, expected, errorTag: null };
  const got = normalize(spec, submitted);
  const correct = got === expected;
  return { correct, expected, errorTag: correct ? null : classifyError(spec, submitted, expected) };
}
