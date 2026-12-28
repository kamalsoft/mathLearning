import type { AttemptSummary } from "./reportScoring";

// medianSec is null when the series has no latency data (assignment submissions).
export interface WeekPoint { label: string; accuracy: number; medianSec: number | null }

// ISO-8601 week label, e.g. "2026-W52". Lexicographic order equals chronological order.
export function isoWeekLabel(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Weekly points from attempts. Accuracy is weighted by items; median latency pools every result in the week.
export function weeklySeries(attempts: AttemptSummary[]): WeekPoint[] {
  const groups = new Map<string, AttemptSummary[]>();
  for (const a of attempts) {
    const t = Date.parse(a.at);
    if (Number.isNaN(t)) continue;
    const label = isoWeekLabel(new Date(t));
    groups.set(label, [...(groups.get(label) ?? []), a]);
  }
  return [...groups.keys()].sort().map((label) => {
    const group = groups.get(label)!;
    const items = group.reduce((s, a) => s + a.items, 0);
    const correct = group.reduce((s, a) => s + a.accuracy * a.items, 0);
    const latencies = group.flatMap((a) => a.results.map((r) => r.latencyMs));
    const medianSec = latencies.length
      ? Math.round((median(latencies) / 1000) * 10) / 10
      : Math.round(median(group.map((a) => a.medianSec)) * 10) / 10;
    return { label, accuracy: items ? correct / items : 0, medianSec };
  });
}
