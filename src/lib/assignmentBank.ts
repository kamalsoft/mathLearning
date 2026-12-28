// Deterministic assignment template bank: 20 skills × 3 tiers × 17 variants = 1020 templates.
// Each template holds 10 items ordered easy → complex. Pure: no I/O, no randomness outside the seeds below.
import type { DrillSpec } from "@/core/types";
import { generateSpec, mulberry32 } from "./drillGen";
import { expectedAnswer } from "./grading";
import { promptText } from "./prompt";
import { SKILL_ORDER, SKILL_STAGE, type SkillId } from "./skills";

export const ASSIGNMENT_BANK_ITEMS = 10;
export const BANK_VARIANTS = 17; // 20 skills × 3 tiers × 17 = 1020
export const TIERS = ["easy", "medium", "hard"] as const;
export type Tier = (typeof TIERS)[number];

// Complexity = number of digits in the prompt text (the prompt's "digit count").
// Limits were chosen from sampled generateSpec output (2000 draws per skill):
//   Stage 1 rules always print 7–8 digits (5-digit operand, the multiplier, and the "0" of "prepend 0"),
//     so easy must allow 8 or those rules could never be generated.
//   The mod-9 prompt contains the digit 9 of "mod-9" and needs 2-digit operands, so its minimum is 8.
//   easy ≤ 9: Stage 1 rules, UT 2×2/3×2/4×3, division, squares, ×25, small sums/complements, and
//     mod-9 checks with a 2-digit first factor (rare for 1000 attempts with lower limits, so 9 keeps generation fast).
//   medium ≤ 11: adds the larger sums, the remaining mod-9 checks, ×125 and complements.
//   hard ≤ 16: the generator's maximum (four 4-digit Eleven Rule addends), so nothing is rejected.
export const DIGIT_LIMIT: Record<Tier, number> = { easy: 9, medium: 11, hard: 16 };

export interface BankItem {
  n: number;           // 1..10 after ordering
  skill: SkillId;
  spec: DrillSpec;
  prompt: string;
  answer: string;
  complexity: number;  // digits in prompt
}

export interface AssignmentTemplate {
  id: string;          // e.g. "s2-eleven-add-easy-07"
  skill: SkillId;
  stage: 1 | 2 | 3 | 4 | 5;
  tier: Tier;
  variant: number;     // 1..BANK_VARIANTS
  fingerprint: string; // FNV-1a of the joined prompts; unique across the bank
  items: BankItem[];
}

const MAX_ATTEMPTS = 1000;
const MAX_SALTS = 100;

// FNV-1a 32-bit: seeds templates and fingerprints the item lists.
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const digitCount = (text: string) => (text.match(/\d/g) ?? []).length;

// Rejects specs over the tier's digit limit and duplicate prompts, then sorts easy → complex (stable).
function buildItems(skill: SkillId, tier: Tier, seed: number): BankItem[] {
  const rng = mulberry32(seed);
  const seen = new Set<string>();
  const items: Omit<BankItem, "n">[] = [];
  for (let attempt = 0; items.length < ASSIGNMENT_BANK_ITEMS; attempt++) {
    if (attempt > MAX_ATTEMPTS) throw new Error(`cannot build ${tier} items for ${skill}`);
    const spec = generateSpec(skill, rng);
    const prompt = promptText(spec);
    const complexity = digitCount(prompt);
    if (complexity > DIGIT_LIMIT[tier] || seen.has(prompt)) continue;
    seen.add(prompt);
    items.push({ skill, spec, prompt, answer: expectedAnswer(spec), complexity });
  }
  return items
    .sort((a, b) => a.complexity - b.complexity)
    .map((item, i) => ({ ...item, n: i + 1 }));
}

function buildTemplate(skill: SkillId, tier: Tier, variant: number, fingerprints: Set<string>): AssignmentTemplate {
  const id = `s${SKILL_STAGE[skill]}-${skill.replace(/_/g, "-")}-${tier}-${String(variant).padStart(2, "0")}`;
  for (let salt = 0; salt < MAX_SALTS; salt++) {
    const items = buildItems(skill, tier, fnv1a(`${id}#${salt}`));
    const fingerprint = fnv1a(items.map((i) => i.prompt).join("\n")).toString(16).padStart(8, "0");
    if (!fingerprints.has(fingerprint)) {
      fingerprints.add(fingerprint);
      return { id, skill, stage: SKILL_STAGE[skill], tier, variant, fingerprint, items };
    }
  }
  throw new Error(`no unique fingerprint for ${id}`);
}

function buildBank(): AssignmentTemplate[] {
  const fingerprints = new Set<string>();
  const out: AssignmentTemplate[] = [];
  for (const skill of SKILL_ORDER) {
    for (const tier of TIERS) {
      for (let variant = 1; variant <= BANK_VARIANTS; variant++) out.push(buildTemplate(skill, tier, variant, fingerprints));
    }
  }
  return out;
}

export const ASSIGNMENT_BANK: readonly AssignmentTemplate[] = buildBank();

export function bankFingerprints(): string[] {
  return ASSIGNMENT_BANK.map((t) => t.fingerprint);
}
