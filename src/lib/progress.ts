import type { ErrorTag, ReduceEvent } from "@/core/types";
import { emptyProgress, HISTORY_KEEP, isMastered, LEITNER_DAYS, nextSkill, stageFor } from "./skills";
import type { PathConfig } from "./path";
import { canAdvance, DEFAULT_RULES, type RulesConfig } from "./rules";
import { TAG_SKILLS } from "./errorSkills";
import { LATENCY_KEEP } from "./state";

// onStateReduce core: merges one graded answer into the learner state.
// path = the admin learning path, so the unlock order matches the server gate (see /api/state). Omitted = default order.
export function reduceProgress(ev: ReduceEvent, rules: RulesConfig = DEFAULT_RULES, path?: PathConfig): ReduceEvent {
  const { state, input, grade, now } = ev;
  const skill = input.spec.skill;
  const p = { ...emptyProgress(), ...state.skills[skill] };
  const nowIso = now;

  // Leitner: the interval comes from the box the answer was given in, then the box moves up; wrong drops to box 1 and is due now.
  if (grade.correct) {
    p.dueAt = new Date(Date.parse(nowIso) + LEITNER_DAYS[p.box - 1] * 86400000).toISOString();
    p.box = Math.min(5, p.box + 1);
  } else {
    p.box = 1;
    p.dueAt = nowIso;
  }

  p.attempts += 1;
  if (grade.correct) p.correct += 1;
  p.last20 = [...p.last20, grade.correct].slice(-HISTORY_KEEP);
  p.mod9Checks += input.mod9Confirmed ? 1 : 0;
  p.lastPracticedAt = nowIso;

  // Errors add their tag; a correct answer clears one open error of each tag that maps to this skill (never below 0).
  const openErrorTags = { ...state.openErrorTags };
  if (grade.errorTag) openErrorTags[grade.errorTag] = (openErrorTags[grade.errorTag] ?? 0) + 1;
  if (grade.correct) {
    for (const tag of Object.keys(TAG_SKILLS) as ErrorTag[]) {
      if (TAG_SKILLS[tag].includes(skill) && (openErrorTags[tag] ?? 0) > 0) openErrorTags[tag]! -= 1;
    }
  }

  const cleanRun = grade.correct && input.hintsUsed === 0;
  const zeroHintStreak = cleanRun ? state.zeroHintStreak + 1 : 0;

  const unlocked = [...state.unlocked];
  const next = nextSkill(skill, path);
  // Strict gate: the stage rules must also pass for the skill being advanced from (and stage-wide aggregates).
  const gateState = { ...state, skills: { ...state.skills, [skill]: p }, openErrorTags, unlocked: [skill] };
  if (isMastered(p) && next && !unlocked.includes(next) && canAdvance(gateState, stageFor(skill, path), rules, path).allowed) unlocked.push(next);

  return {
    ...ev,
    state: {
      ...state,
      skills: { ...state.skills, [skill]: p },
      unlocked,
      openErrorTags,
      zeroHintStreak,
      bestZeroHintStreak: Math.max(state.bestZeroHintStreak, zeroHintStreak),
      recentLatencyMs: [...state.recentLatencyMs, input.latencyMs].slice(-LATENCY_KEEP),
      updatedAt: nowIso,
    },
  };
}
