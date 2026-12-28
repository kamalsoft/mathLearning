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
