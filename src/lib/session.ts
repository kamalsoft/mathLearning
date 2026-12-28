import type { DrillSpec, LearnerState } from "@/core/types";
import { isMastered, type SkillId } from "./skills";
import type { PathConfig } from "./path";
import { activeSkillFor, decayAlerts, totalAttempts } from "./state";
import { generateSpec } from "./drillGen";

// Picks the next item. Priority: decay requeue → due review (every 3rd item) → active skill.
// Returns the raw generated spec; callers pass it through the kernel's onDrillGenerate hook.
export function selectNext(state: LearnerState, now: Date, rng: () => number, path?: PathConfig): { skill: SkillId; spec: DrillSpec; reason: string } {
  const requeue = decayAlerts(state, now);
  const due = state.unlocked.filter((s) => {
    const p = state.skills[s];
    return isMastered(p) && p?.dueAt && Date.parse(p.dueAt) <= now.getTime();
  });
  let skill: SkillId;
  let reason: string;
  if (requeue.length) {
    skill = requeue[0].skill;
    reason = `requeued: ${requeue[0].reason}`;
  } else if (due.length && totalAttempts(state) % 3 === 2) {
    skill = due[0];
    reason = "spaced review (Leitner due)";
  } else {
    const chosen = state.activeSkill;
    const usable = state.unlocked.includes(chosen) && !isMastered(state.skills[chosen]);
    skill = usable ? chosen : activeSkillFor(state, path);
    reason = "active skill";
  }
  return { skill, spec: generateSpec(skill, rng), reason };
}

