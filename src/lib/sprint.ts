export const SPRINT_SECONDS = 60;
export const SPRINT_MAX_ITEMS = 50; // server limit for one quiz attempt

export interface SprintSummary { answered: number; correct: number; accuracy: number; avgSec: number }

// Items come from the sprint itself; latency is per item in ms.
export function sprintSummary(items: { correct: boolean; latencyMs: number }[]): SprintSummary {
  const answered = items.length;
  const correct = items.filter((i) => i.correct).length;
  const totalMs = items.reduce((s, i) => s + i.latencyMs, 0);
  return {
    answered,
    correct,
    accuracy: answered ? correct / answered : 0,
    avgSec: answered ? Math.round((totalMs / answered / 1000) * 10) / 10 : 0,
  };
}
