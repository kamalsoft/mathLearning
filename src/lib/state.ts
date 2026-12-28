import type { LearnerState } from "@/core/types";
import type { PathConfig } from "./path";
import { isMastered, rollingAccuracy, DECAY_HOURS, DECAY_ACCURACY, orderFor, type SkillId } from "./skills";

export const LATENCY_KEEP = 50;

export function initialState(now: Date, userId = "usr_local"): LearnerState {
  return {
    userId,
    schemaVersion: 2,
    startedOn: now.toISOString().slice(0, 10),
    activeSkill: "x2",
    unlocked: ["x2"],
    skills: {},
    openErrorTags: {},
    zeroHintStreak: 0,
    bestZeroHintStreak: 0,
    recentLatencyMs: [],
    updatedAt: now.toISOString(),
  };
}

export function totalAttempts(state: LearnerState): number {
  return Object.values(state.skills).reduce((s, p) => s + (p?.attempts ?? 0), 0);
}

// Week number from startedOn (week 1 = first 7 days). Drives the rhythm rule: mod 9 mandatory from week 3.
export function weekOf(state: LearnerState, now: Date): number {
  const start = Date.parse(state.startedOn + "T00:00:00Z");
  const days = Math.floor((now.getTime() - start) / 86400000);
  return Math.max(1, Math.floor(days / 7) + 1);
}

export const STUCK_ATTEMPTS = 40;

// Stuck gate (option A): reports unlocked, unmastered skills with ≥ 40 attempts. Unlocks nothing.
export function stuckSkills(state: LearnerState): SkillId[] {
  return state.unlocked.filter((s) => !isMastered(state.skills[s]) && (state.skills[s]?.attempts ?? 0) >= STUCK_ATTEMPTS);
}

export function activeSkillFor(state: LearnerState, path?: PathConfig): SkillId {
  const open = orderFor(path).find((s) => state.unlocked.includes(s) && !isMastered(state.skills[s]));
  return open ?? state.unlocked[state.unlocked.length - 1] ?? "x2";
}

export interface DecayAlert { skill: SkillId; reason: "idle_over_72h" | "accuracy_below_85" }

// Regression & decay alerts (CLAUDE.md §5.1 item 4). Flagged skills are re-queued in Practice.
export function decayAlerts(state: LearnerState, now: Date): DecayAlert[] {
  const alerts: DecayAlert[] = [];
  for (const skill of state.unlocked) {
    const p = state.skills[skill];
    if (!p || p.attempts === 0) continue;
    if (p.lastPracticedAt && now.getTime() - Date.parse(p.lastPracticedAt) > DECAY_HOURS * 3600_000) {
      alerts.push({ skill, reason: "idle_over_72h" });
    } else if (p.last20.length >= 5 && (rollingAccuracy(p) ?? 1) < DECAY_ACCURACY) {
      alerts.push({ skill, reason: "accuracy_below_85" });
    }
  }
  return alerts;
}

