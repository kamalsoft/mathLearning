// Banners computed from progress and rules. Pure: the caller passes `now`.
import type { LearnerState } from "@/core/types";
import { isMastered, SKILL_ORDER, SKILL_STAGE } from "./skills";
import { activeSkillFor, decayAlerts } from "./state";
import { canAdvance, type RulesConfig } from "./rules";

export type BannerTarget = "practice" | "report" | "learn" | "assignments";
export interface Banner {
  id: string;
  tone: "info" | "success" | "warning";
  text: string;
  action?: { label: string; target: BannerTarget };
}

export function bannersFor(state: LearnerState, rules: RulesConfig, now: Date): Banner[] {
  const out: Banner[] = [];
  const last = state.unlocked[state.unlocked.length - 1];
  const lastStage = last ? SKILL_STAGE[last] : 1;
  // The unlock list is in order, so the newest unlock is the last entry; it marks a stage start when it is the first skill of its stage.
  const justUnlockedStage = lastStage > 1 && state.unlocked.find((s) => SKILL_STAGE[s] === lastStage) === last;
  if (justUnlockedStage) {
    out.push({ id: `stage-unlocked-${lastStage}`, tone: "success", text: `Stage ${lastStage} unlocked`, action: { label: "Open Practice", target: "practice" } });
  }

  const current = SKILL_STAGE[activeSkillFor(state)];
  if (current < 5) {
    const remaining = SKILL_ORDER.filter((s) => SKILL_STAGE[s] === current && !isMastered(state.skills[s])).length;
    if (!justUnlockedStage) {
      out.push({ id: "keep-going", tone: "info", text: `Keep going: ${remaining} skill${remaining === 1 ? "" : "s"} to master for Stage ${current + 1}`, action: { label: "Open Practice", target: "practice" } });
    }
    const gate = canAdvance(state, current, rules);
    if (!gate.allowed) {
      const more = gate.reasons.length > 1 ? ` (+${gate.reasons.length - 1} more)` : "";
      out.push({ id: `gate-${current + 1}`, tone: "info", text: `Gate: what is missing for Stage ${current + 1}: ${gate.reasons[0]}${more}`, action: { label: "Open Practice", target: "practice" } });
    }
  }

  for (const alert of decayAlerts(state, now)) {
    const why = alert.reason === "idle_over_72h" ? "not practised for 72+ hours" : "rolling accuracy below 85%";
    out.push({ id: `decay-${alert.skill}`, tone: "warning", text: `Decay alert: review ${alert.skill} (${why})`, action: { label: "Review now", target: "practice" } });
  }

  return out;
}
