import { STAGE1_RULE_IDS, type Stage1RuleId } from "./stage1Rules";
import type { PathConfig } from "./path"; // type-only import: path.ts imports this file at runtime

export type UtSkill = "ut_2x2" | "ut_3x2" | "ut_4x3";
export type SkillId =
  | Stage1RuleId
  | "eleven_add"
  | "mod9"
  | UtSkill
  | "div_1digit"
  | "square"
  | "x25"
  | "x125"
  | "complement";

// Unlock order: the next skill unlocks when the previous one reaches the mastery gate.
export const SKILL_ORDER: SkillId[] = [
  ...STAGE1_RULE_IDS,
  "eleven_add", "mod9",
  "ut_2x2", "ut_3x2", "ut_4x3",
  "div_1digit", "square",
  "x25", "x125", "complement",
];

export const SKILL_STAGE: Record<SkillId, 1 | 2 | 3 | 4 | 5> = {
  x2: 1, x11: 1, x12: 1, x5: 1, x6: 1, x7: 1, x9: 1, x8: 1, x4: 1, x3: 1,
  eleven_add: 2, mod9: 2,
  ut_2x2: 3, ut_3x2: 3, ut_4x3: 3,
  div_1digit: 4, square: 4,
  x25: 5, x125: 5, complement: 5,
};

export const SKILL_LABEL: Record<SkillId, string> = {
  x2: "×2 (Tier 1)", x11: "×11 (Tier 1)", x12: "×12 (Tier 1)",
  x5: "×5 (Tier 2)", x6: "×6 (Tier 2)", x7: "×7 (Tier 2)",
  x9: "×9 (Tier 3)", x8: "×8 (Tier 3)", x4: "×4 (Tier 3)", x3: "×3 (Tier 3)",
  eleven_add: "Eleven Rule addition",
  mod9: "mod 9 check",
  ut_2x2: "UT 2×2",
  ut_3x2: "UT 3×2",
  ut_4x3: "UT 4×3",
  div_1digit: "Division by 1 digit",
  square: "Squares",
  x25: "×25 (÷4 ×100)",
  x125: "×125 (÷8 ×1000)",
  complement: "Complements (10ᵏ − x)",
};

export const MASTERY_WINDOW = 20;          // last N drills
export const HISTORY_KEEP = 50;            // drills kept in last20; rules may gate on windows up to 50
export const MASTERY_THRESHOLD = 0.9;      // ≥ 90% over the window
export const DECAY_HOURS = 72;             // not practised for > 72h → requeue
export const DECAY_ACCURACY = 0.85;        // rolling accuracy below → requeue
export const LEITNER_DAYS = [1, 2, 4, 8, 16] as const;

export interface SkillProgress {
  attempts: number;
  correct: number;
  last20: boolean[];
  box: number;                 // Leitner box 1–5
  dueAt: string | null;        // ISO, when the next review is due
  lastPracticedAt: string | null;
  mod9Checks: number;          // mod-9 panels completed
}

export function emptyProgress(): SkillProgress {
  return { attempts: 0, correct: 0, last20: [], box: 1, dueAt: null, lastPracticedAt: null, mod9Checks: 0 };
}

export function rollingAccuracy(p: SkillProgress | undefined): number | null {
  const w = p?.last20.slice(-MASTERY_WINDOW) ?? [];
  if (w.length === 0) return null;
  return w.filter(Boolean).length / w.length;
}

export function isMastered(p: SkillProgress | undefined): boolean {
  if (!p || p.last20.length < MASTERY_WINDOW) return false;
  return (rollingAccuracy(p) ?? 0) >= MASTERY_THRESHOLD;
}

// `path` undefined means DEFAULT_PATH, i.e. the static SKILL_ORDER / SKILL_STAGE grouping above.
export function orderFor(path?: PathConfig): SkillId[] {
  if (!path) return SKILL_ORDER;
  return (["1", "2", "3", "4", "5"] as const).flatMap((k) => path.stages[k]);
}

export function stageFor(skill: SkillId, path?: PathConfig): 1 | 2 | 3 | 4 | 5 {
  if (!path) return SKILL_STAGE[skill];
  const k = (["1", "2", "3", "4", "5"] as const).find((n) => path.stages[n].includes(skill));
  return k ? (Number(k) as 1 | 2 | 3 | 4 | 5) : SKILL_STAGE[skill];
}

export function nextSkill(current: SkillId, path?: PathConfig): SkillId | null {
  const order = orderFor(path);
  const i = order.indexOf(current);
  return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
}
