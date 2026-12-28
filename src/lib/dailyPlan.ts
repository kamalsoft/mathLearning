import type { LearnerState } from "@/core/types";
import { isMastered, SKILL_STAGE, type SkillId } from "./skills";
import { activeSkillFor, decayAlerts, weekOf } from "./state";

export const PLAN_MINUTES = 10;
export const PLAN_ITEMS = 15; // ~1 item per 40 s over 10 minutes

export interface DailyPlan {
  minutes: number;
  week: number;
  mod9Reminder: boolean;
  requeued: SkillId[];
  dueReviews: SkillId[];
  activeSkill: SkillId;
  items: number;
}

// Mirrors selectNext: requeued skills first, then the active skill (or the first open skill if it is mastered).
// Leitner reviews are interleaved by selectNext every third item, so they are listed here, not chosen.
export function dailyPlan(state: LearnerState, now: Date): DailyPlan {
  const week = weekOf(state, now);
  const requeued = decayAlerts(state, now).map((a) => a.skill);
  const dueReviews = state.unlocked.filter((s) => {
    const p = state.skills[s];
    return isMastered(p) && !!p?.dueAt && Date.parse(p.dueAt) <= now.getTime();
  });
  const chosen = state.activeSkill;
  const usable = state.unlocked.includes(chosen) && !isMastered(state.skills[chosen]);
  const activeSkill = requeued[0] ?? (usable ? chosen : activeSkillFor(state));
  const mod9Reminder = week >= 3 || state.unlocked.some((s) => SKILL_STAGE[s] >= 2);
  return { minutes: PLAN_MINUTES, week, mod9Reminder, requeued, dueReviews, activeSkill, items: PLAN_ITEMS };
}
