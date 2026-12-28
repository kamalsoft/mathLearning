// Plain-words line for the header: which skill opens next, and what the active skill still needs to get there.
// Mirrors canAdvance in rules.ts (drill count, window, threshold); the gate itself is not changed here.
import type { LearnerState } from "@/core/types";
import type { PathConfig } from "./path";
import { DEFAULT_RULES, type RulesConfig } from "./rules";
import { nextSkill, SKILL_LABEL, stageFor } from "./skills";

export function nextUnlockText(state: LearnerState, rules: RulesConfig = DEFAULT_RULES, path?: PathConfig): string | null {
  const current = state.activeSkill;
  let next = nextSkill(current, path);
  while (next && state.unlocked.includes(next)) next = nextSkill(next, path);
  if (!next) return null;

  const stage = stageFor(current, path);
  const sr = rules.stages[stage - 1];
  const attempts = state.skills[current]?.attempts ?? 0;
  const recent = (state.skills[current]?.last20 ?? []).slice(-sr.masteryWindow);
  const correct = recent.filter(Boolean).length;
  const need = Math.ceil(sr.masteryThreshold * sr.masteryWindow - 1e-9); // shortcut: float guard for thresholds like 0.9 × 20
  const cur = SKILL_LABEL[current];
  const nxt = SKILL_LABEL[next];

  if (attempts < sr.minAttemptsPerSkill) return `Next: ${nxt} opens after ${sr.minAttemptsPerSkill - attempts} more ${cur} drills.`;
  if (recent.length < sr.masteryWindow) return `Next: ${nxt} opens after ${sr.masteryWindow - recent.length} more ${cur} drills.`;
  if (correct < need) {
    return `Next: ${nxt} unlocks when you get ${need} of your last ${sr.masteryWindow} ${cur} drills right (${Math.round(sr.masteryThreshold * 100)}%). You have ${correct}.`;
  }
  return `Next: ${nxt} opens once every condition for Stage ${stage} is met.`;
}
