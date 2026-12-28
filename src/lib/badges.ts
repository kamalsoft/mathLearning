// Badges computed from progress. Pure. Eight at most.
import type { LearnerState } from "@/core/types";
import { isMastered, SKILL_ORDER, SKILL_STAGE } from "./skills";
import { MOD9_SKILLS } from "./reportScoring";

export interface Badge { id: string; title: string; description: string; earned: boolean; progressText: string }

const SPEED_MS = 8000;

export function badgesFor(state: LearnerState): Badge[] {
  const badges: Badge[] = [];

  for (const n of [1, 2, 3, 4, 5] as const) {
    const skills = SKILL_ORDER.filter((s) => SKILL_STAGE[s] === n);
    const done = skills.filter((s) => isMastered(state.skills[s])).length;
    badges.push({
      id: `stage${n}`, title: `Stage ${n} complete`, description: `Master every Stage ${n} skill`,
      earned: done === skills.length, progressText: `${done} of ${skills.length} skills mastered`,
    });
  }

  // Approximation: lifetime mod-9 checks over lifetime mod-9-eligible drills, not a true last-20 window.
  const eligible = SKILL_ORDER.filter((s) => MOD9_SKILLS.has(s));
  const mod9Drills = eligible.reduce((sum, s) => sum + (state.skills[s]?.attempts ?? 0), 0);
  const mod9Checks = eligible.reduce((sum, s) => sum + (state.skills[s]?.mod9Checks ?? 0), 0);
  const rate = mod9Drills ? mod9Checks / mod9Drills : 0;
  badges.push({
    id: "mod9_habit", title: "Mod-9 habit", description: "Check at least 80% of mod-9 drills (20 drills minimum)",
    earned: mod9Drills >= 20 && rate >= 0.8,
    progressText: `${Math.min(mod9Drills, 20)} of 20 mod-9 drills; ${Math.round(rate * 100)}% checked`,
  });

  const last10 = state.recentLatencyMs.slice(-10);
  const sorted = [...last10].sort((a, b) => a - b);
  const median = sorted.length ? (sorted.length % 2 ? sorted[sorted.length >> 1] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2) : 0;
  badges.push({
    id: "speed", title: "Speed (median under 8 s on last 10)", description: "Median answer time under 8 seconds over your last 10 drills",
    earned: last10.length === 10 && median < SPEED_MS,
    progressText: last10.length < 10 ? `${last10.length} of 10 timed drills` : `median ${(median / 1000).toFixed(1)} s over last 10`,
  });

  const best = state.bestZeroHintStreak;
  badges.push({
    id: "zero_hint_10", title: "Zero-hint streak 10", description: "Ten correct answers in a row with no hints",
    earned: best >= 10, progressText: `best streak ${Math.min(best, 10)} of 10`,
  });

  return badges;
}
