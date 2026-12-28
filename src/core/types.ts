import type { Stage1RuleId } from "@/lib/stage1Rules";
import type { SkillId, SkillProgress, UtSkill } from "@/lib/skills";
import type { RulesConfig } from "@/lib/rules";
import type { PathConfig } from "@/lib/path";
import type { SectionsRecord } from "@/lib/sections";

export type ErrorTag =
  | "missed_odd_plus_5"
  | "halving_remainder_error"
  | "wrong_rule_formula"
  | "neighbor_misalignment"
  | "ut_pair_window_error"
  | "digit_sum_mismatch";

// One practice item. Answers are strings so every skill family can share one grader.
export type DrillSpec =
  | { kind: "mul1"; skill: Stage1RuleId; a: number }                       // 5-digit Stage 1 rules
  | { kind: "mulk"; skill: "x25" | "x125"; a: number }                     // Stage 5 factoring
  | { kind: "add"; skill: "eleven_add"; addends: number[] }                // Stage 2 Eleven Rule
  | { kind: "mod9"; skill: "mod9"; a: number; b: number; claimed: number } // Stage 2 verdict pass/fail
  | { kind: "ut"; skill: UtSkill; a: number; b: number }                   // Stage 3 UT
  | { kind: "div"; skill: "div_1digit"; dividend: number; divisor: number } // Stage 4 "q r"
  | { kind: "square"; skill: "square"; a: number }                         // Stage 4 squares
  | { kind: "complement"; skill: "complement"; x: number; digits: 2 | 3 }; // Stage 5 10^k − x

export interface AnswerInput {
  spec: DrillSpec;
  submitted: string;
  hintsUsed: number;
  latencyMs: number;
  mod9Confirmed: boolean;   // learner completed the mod-9 check panel
}

export interface Grade {
  correct: boolean;
  expected: string;
  errorTag: ErrorTag | null;
}

export interface RemediationCard {
  errorTag: ErrorTag;
  diagram: "tier2_odd_parity" | "tier3_complement" | "ut_window" | "mod9_drill";
  title: string;
  hint: string;
}

export interface ReduceEvent {
  state: LearnerState;
  input: AnswerInput;
  grade: Grade;
  now: string;              // ISO
  rules?: RulesConfig;      // admin level rules; reducer falls back to DEFAULT_RULES
  path?: PathConfig;        // admin learning path; reducer falls back to the default order
}

export interface LearnerState {
  userId: string;            // "usr_local" in v1
  schemaVersion: 2;
  startedOn: string;         // YYYY-MM-DD, drives the week tracker
  activeSkill: SkillId;
  unlocked: SkillId[];
  skills: Partial<Record<SkillId, SkillProgress>>;
  openErrorTags: Partial<Record<ErrorTag, number>>;
  zeroHintStreak: number;
  bestZeroHintStreak: number;
  recentLatencyMs: number[]; // last 50 drills
  sections?: SectionsRecord; // server-owned: Foundations check result and admin section overrides
  updatedAt: string;         // ISO
}
