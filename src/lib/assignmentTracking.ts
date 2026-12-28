// Pure helpers for assignment tracking (migration 007): completion time and the six-month uniqueness window.
export const MAX_DURATION_SEC = 86400;
export const UNIQUENESS_MONTHS = 6;

// Seconds from start to submit, or null when the assignment was never opened or the gap is outside 0..86400.
export function durationSeconds(startedAt: string | null | undefined, submittedAt: string): number | null {
  if (!startedAt) return null;
  const sec = Math.floor((Date.parse(submittedAt) - Date.parse(startedAt)) / 1000);
  return Number.isFinite(sec) && sec >= 0 && sec <= MAX_DURATION_SEC ? sec : null;
}

// ISO lower bound of the uniqueness window: templates assigned at or after it count as used.
// Day is clamped to the target month's last day (Aug 31 - 6 months = Feb 28), so the window never overflows into March.
export function uniquenessSince(now: Date): string {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() - UNIQUENESS_MONTHS;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(
    y, m, Math.min(now.getUTCDate(), lastDay),
    now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds(), now.getUTCMilliseconds(),
  )).toISOString();
}

// Trends: a group (template or skill) or the whole bank needs at least this many completed assignments before its averages are shown.
export const MIN_TREND_SAMPLE = 3;

export interface TrendRow {
  templateId: string | null;
  skills: string[];
  submitted: boolean;          // at least one submission
  percent: number | null;      // first submission's score
  durationSec: number | null;  // first submission's completion time
}

export interface TrendGroup {
  key: string;
  assigned: number;
  completed: number;
  completionRate: number | null;   // completed / assigned, null when nothing assigned
  avgDurationSec: number | null;   // null when no completion time was recorded
  avgPercent: number | null;       // null when nothing completed
  enoughData: boolean;
}

export interface TrendSummary {
  enoughData: boolean;
  message: string;                 // plain sentence for the admin
  overall: TrendGroup;
  byTemplate: TrendGroup[];
  bySkill: TrendGroup[];
}

const mean = (xs: number[]) => (xs.length === 0 ? null : Math.round(xs.reduce((a, b) => a + b, 0) / xs.length));

function group(key: string, rows: TrendRow[]): TrendGroup {
  const done = rows.filter((r) => r.submitted);
  const durations = done.map((r) => r.durationSec).filter((d): d is number => d !== null);
  const percents = done.map((r) => r.percent).filter((p): p is number => p !== null);
  return {
    key,
    assigned: rows.length,
    completed: done.length,
    completionRate: rows.length === 0 ? null : done.length / rows.length,
    avgDurationSec: mean(durations),
    avgPercent: mean(percents),
    enoughData: done.length >= MIN_TREND_SAMPLE,
  };
}

// Pure: groups rows by template and by skill (an assignment counts once per skill it covers).
export function summarizeTrends(rows: TrendRow[]): TrendSummary {
  const overall = group("all", rows);
  const byTemplate = new Map<string, TrendRow[]>();
  const bySkill = new Map<string, TrendRow[]>();
  for (const r of rows) {
    if (r.templateId) byTemplate.set(r.templateId, [...(byTemplate.get(r.templateId) ?? []), r]);
    for (const s of r.skills) bySkill.set(s, [...(bySkill.get(s) ?? []), r]);
  }
  const message = overall.assigned === 0
    ? "Not enough data yet: no assignments have been made."
    : overall.completed < MIN_TREND_SAMPLE
      ? `Not enough data yet: ${overall.completed} of ${MIN_TREND_SAMPLE} completed assignments needed before averages are shown.`
      : "";
  return {
    enoughData: overall.enoughData,
    message,
    overall,
    byTemplate: [...byTemplate].map(([k, v]) => group(k, v)).sort((a, b) => b.assigned - a.assigned || a.key.localeCompare(b.key)),
    bySkill: [...bySkill].map(([k, v]) => group(k, v)).sort((a, b) => a.key.localeCompare(b.key)),
  };
}
