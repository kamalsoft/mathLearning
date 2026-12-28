// Admin-configurable level rules. Pure: no file access here (see rulesStore.ts for the global file).
import type { ErrorTag, LearnerState } from "@/core/types";
import { orderFor, stageFor, type SkillId } from "./skills";
import type { PathConfig } from "./path";
import { MOD9_SKILLS } from "./reportScoring";
import { TAG_SKILLS } from "./errorSkills";

export interface StageRules {
  stage: 1 | 2 | 3 | 4 | 5;
  masteryThreshold: number;          // 0.5–1, rolling accuracy a skill needs
  masteryWindow: number;             // 5–50 most recent drills the accuracy is measured over
  minAttemptsPerSkill: number;       // 1–200 lifetime drills before a skill can pass
  modNineMinPercent: number;         // 0–100, mod-9 check rate required (stage 2+, mod-9 skills only)
  maxOpenErrorTagsPerStage: number;  // 0–50; 50 means no limit
}

export interface RulesConfig {
  schemaVersion: 1;
  stages: [StageRules, StageRules, StageRules, StageRules, StageRules];
}

export interface GateResult { allowed: boolean; reasons: string[] }

const stageDefaults = (stage: StageRules["stage"]): StageRules => ({
  stage,
  masteryThreshold: 0.9,
  masteryWindow: 20,
  minAttemptsPerSkill: 20,   // the 20-drill window already implies 20 attempts, so this matches today's behaviour
  modNineMinPercent: 0,
  maxOpenErrorTagsPerStage: 50,
});

export const DEFAULT_RULES: RulesConfig = {
  schemaVersion: 1,
  stages: [stageDefaults(1), stageDefaults(2), stageDefaults(3), stageDefaults(4), stageDefaults(5)],
};

export class RulesError extends Error {
  constructor(public readonly fields: Record<string, string>) {
    super(`invalid rules: ${Object.keys(fields).join(", ")}`);
    this.name = "RulesError";
  }
}

const RANGES = {
  masteryThreshold: { min: 0.5, max: 1, integer: false },
  masteryWindow: { min: 5, max: 50, integer: true },
  minAttemptsPerSkill: { min: 1, max: 200, integer: true },
  modNineMinPercent: { min: 0, max: 100, integer: true },
  maxOpenErrorTagsPerStage: { min: 0, max: 50, integer: true },
} as const;

// Validates an admin PUT. Collects every bad field, then throws RulesError keyed by path (e.g. "stages[2].masteryWindow").
export function validateRules(raw: unknown): RulesConfig {
  const fields: Record<string, string> = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new RulesError({ rules: "must be an object" });
  const r = raw as Record<string, unknown>;
  if (r.schemaVersion !== 1) fields.schemaVersion = "schemaVersion must be 1";
  if (!Array.isArray(r.stages) || r.stages.length !== 5) {
    fields.stages = "stages must be a list of 5 stages";
    throw new RulesError(fields);
  }
  const out: StageRules[] = r.stages.map((s, i) => {
    const path = `stages[${i}]`;
    if (typeof s !== "object" || s === null) { fields[path] = "must be an object"; return stageDefaults((i + 1) as StageRules["stage"]); }
    const o = s as Record<string, unknown>;
    if (o.stage !== i + 1) fields[`${path}.stage`] = `must be ${i + 1}`;
    for (const key of Object.keys(RANGES) as (keyof typeof RANGES)[]) {
      const { min, max, integer } = RANGES[key];
      const v = o[key];
      const ok = typeof v === "number" && Number.isFinite(v) && v >= min && v <= max && (!integer || Number.isInteger(v));
      if (!ok) fields[`${path}.${key}`] = `${key} must be ${integer ? "a whole number" : "a number"} from ${min} to ${max}`;
    }
    return {
      stage: (i + 1) as StageRules["stage"],
      masteryThreshold: o.masteryThreshold as number,
      masteryWindow: o.masteryWindow as number,
      minAttemptsPerSkill: o.minAttemptsPerSkill as number,
      modNineMinPercent: o.modNineMinPercent as number,
      maxOpenErrorTagsPerStage: o.maxOpenErrorTagsPerStage as number,
    };
  });
  if (Object.keys(fields).length > 0) throw new RulesError(fields);
  return { schemaVersion: 1, stages: out as RulesConfig["stages"] };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Plain-English list of every unmet condition for one stage. Empty reasons = allowed.
// Per-skill checks cover the stage skills in state.unlocked; mod-9 and open-error checks are stage-wide.
export function canAdvance(state: LearnerState, stage: 1 | 2 | 3 | 4 | 5, rules: RulesConfig = DEFAULT_RULES, path?: PathConfig): GateResult {
  const sr = rules.stages[stage - 1];
  const reasons: string[] = [];
  const unlockedHere = state.unlocked.filter((s) => stageFor(s, path) === stage);

  for (const skill of unlockedHere) {
    const p = state.skills[skill];
    const attempts = p?.attempts ?? 0;
    if (attempts < sr.minAttemptsPerSkill) {
      reasons.push(`${sr.minAttemptsPerSkill - attempts} drills short of ${sr.minAttemptsPerSkill} attempts for ${skill}`);
      continue;
    }
    const recent = (p?.last20 ?? []).slice(-sr.masteryWindow);
    if (recent.length < sr.masteryWindow) {
      reasons.push(`${skill}: ${plural(sr.masteryWindow - recent.length, "more drill")} needed for the ${sr.masteryWindow}-drill window`);
      continue;
    }
    const correct = recent.filter(Boolean).length;
    if (correct / recent.length < sr.masteryThreshold) {
      reasons.push(`${skill}: ${correct} of ${recent.length} recent drills correct (needs ${pct(sr.masteryThreshold)})`);
    }
  }

  if (stage >= 2 && sr.modNineMinPercent > 0) {
    const eligible = orderFor(path).filter((s) => stageFor(s, path) === stage && MOD9_SKILLS.has(s) && state.unlocked.includes(s));
    if (eligible.length > 0) {
      const attempts = eligible.reduce((sum, s) => sum + (state.skills[s]?.attempts ?? 0), 0);
      const checks = eligible.reduce((sum, s) => sum + (state.skills[s]?.mod9Checks ?? 0), 0);
      const rate = attempts ? Math.round((checks / attempts) * 100) : 0;
      if (rate < sr.modNineMinPercent) reasons.push(`mod-9 check rate ${rate}% (needs ${sr.modNineMinPercent}%)`);
    }
  }

  if (sr.maxOpenErrorTagsPerStage < 50) {
    const stageSkills = new Set<SkillId>(orderFor(path).filter((s) => stageFor(s, path) === stage));
    const open = (Object.keys(state.openErrorTags) as ErrorTag[])
      .filter((tag) => TAG_SKILLS[tag].some((s) => stageSkills.has(s)))
      .reduce((sum, tag) => sum + (state.openErrorTags[tag] ?? 0), 0);
    if (open > sr.maxOpenErrorTagsPerStage) {
      reasons.push(`${plural(open, "open error")} in Stage ${stage} (max ${sr.maxOpenErrorTagsPerStage})`);
    }
  }

  return { allowed: reasons.length === 0, reasons };
}
