import type { LearnerState } from "@/core/types";
import { SKILL_ORDER, SKILL_STAGE, type SkillId } from "./skills";
import { generateSpec } from "./drillGen";
import { needsMod9Panel } from "./prompt";

// CLAUDE.md §5.1 item 1: composite mastery index. Weights live here, in one place.
export const WEIGHTS = { accuracy: 0.4, speed: 0.25, mod9: 0.2, streak: 0.15 } as const;

// Skills whose drills can carry the mod-9 panel, read from the spec kind each skill generates.
export const MOD9_SKILLS = new Set<SkillId>(SKILL_ORDER.filter((s) => needsMod9Panel(generateSpec(s, () => 0.5))));

// Median of a list; even lengths average the two middle values.
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export interface CompositeIndex {
  score: number;                       // 0–100
  parts: { accuracy: number; speed: number; mod9: number; streak: number };  // each 0–1
}

export function compositeIndex(state: LearnerState): CompositeIndex {
  let correct = 0;
  let attempts = 0;
  let stage2Attempts = 0;
  let stage2Mod9 = 0;
  for (const [skill, p] of Object.entries(state.skills) as [SkillId, NonNullable<LearnerState["skills"][SkillId]>][]) {
    if (!p) continue;
    correct += p.correct;
    attempts += p.attempts;
    if (SKILL_STAGE[skill] >= 2 && MOD9_SKILLS.has(skill)) {
      stage2Attempts += p.attempts;
      stage2Mod9 += p.mod9Checks;
    }
  }
  const accuracy = attempts ? correct / attempts : 0;

  // Speed = percentile rank of the latest median (last 10) in the last-50 history: (slower + ½·tied) / N; faster = higher, all equal = 0.5.
  const history = state.recentLatencyMs;
  let speed = 0;
  if (history.length >= 5) {
    const latest = median(history.slice(-10));
    const slower = history.filter((ms) => ms > latest).length;
    const tied = history.filter((ms) => ms === latest).length;
    speed = (slower + 0.5 * tied) / history.length;
  }

  const mod9 = stage2Attempts ? Math.min(1, stage2Mod9 / stage2Attempts) : 0;
  const streak = Math.min(1, state.bestZeroHintStreak / 20);
  const score = Math.round(100 * (WEIGHTS.accuracy * accuracy + WEIGHTS.speed * speed + WEIGHTS.mod9 * mod9 + WEIGHTS.streak * streak));
  return { score, parts: { accuracy, speed, mod9, streak } };
}

export interface QuizItemResult {
  skill: SkillId;
  correct: boolean;
  latencyMs: number;
  errorTag: string | null;
  expected: string;
  submitted: string;
}

export interface AttemptSummary {
  id: string;
  at: string;
  items: number;
  accuracy: number;
  medianSec: number;
  errorTags: string[];       // tags that occurred in this attempt
  deltaAccuracy: number | null;
  deltaMedianSec: number | null;
  resolvedErrorTags: string[];
  results: QuizItemResult[];
}

export function summarizeAttempt(items: QuizItemResult[], previous: AttemptSummary | null, at: string, id: string): AttemptSummary {
  const correct = items.filter((i) => i.correct).length;
  const accuracy = items.length ? correct / items.length : 0;
  const medianMs = median(items.map((i) => i.latencyMs));
  const medianSec = Math.round((medianMs / 1000) * 10) / 10;
  const errorTags = [...new Set(items.map((i) => i.errorTag).filter((t): t is string => !!t))].sort();
  const resolvedErrorTags = previous ? previous.errorTags.filter((t) => !errorTags.includes(t)) : [];
  return {
    id, at, items: items.length, accuracy, medianSec, errorTags,
    deltaAccuracy: previous ? Math.round((accuracy - previous.accuracy) * 1000) / 1000 : null,
    deltaMedianSec: previous ? Math.round((medianSec - previous.medianSec) * 10) / 10 : null,
    resolvedErrorTags,
    results: items,
  };
}
