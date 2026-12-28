// Assignment rotation: weekly (default: Thursday) or monthly (nth Thursday). All dates are UTC calendar dates.
export type Schedule =
  | { mode: "weekly"; weekday: number }
  | { mode: "monthly"; weekday: number; week: number };

export const DEFAULT_SCHEDULE: Schedule = { mode: "weekly", weekday: 4 };

export class ScheduleError extends Error {
  constructor(public readonly fields: Record<string, string>) {
    super(`invalid assignment schedule: ${Object.keys(fields).join(", ")}`);
    this.name = "ScheduleError";
  }
}

const isInt = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

// Strict: rejects non-objects, unknown keys, and out-of-range weekday (0 = Sunday) or week (1–4).
export function validateSchedule(raw: unknown): Schedule {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new ScheduleError({ schedule: "Schedule must be an object." });
  const r = raw as Record<string, unknown>;
  const fields: Record<string, string> = {};
  const allowed = r.mode === "monthly" ? ["mode", "weekday", "week"] : ["mode", "weekday"];
  for (const key of Object.keys(r)) if (!allowed.includes(key)) fields[key] = `Unknown field "${key}".`;
  if (r.mode !== "weekly" && r.mode !== "monthly") fields.mode = 'Mode must be "weekly" or "monthly".';
  if (!isInt(r.weekday, 0, 6)) fields.weekday = "Weekday must be an integer from 0 (Sunday) to 6 (Saturday).";
  if (r.mode === "monthly" && !isInt(r.week, 1, 4)) fields.week = "Week must be an integer from 1 to 4.";
  if (Object.keys(fields).length > 0) throw new ScheduleError(fields);
  return r.mode === "monthly"
    ? { mode: "monthly", weekday: r.weekday as number, week: r.week as number }
    : { mode: "weekly", weekday: r.weekday as number };
}

const DAY_MS = 86_400_000;

// Date.UTC of the nth weekday of a month; week 1–4 always falls inside the month.
function nthWeekday(year: number, month: number, weekday: number, week: number): number {
  const firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return Date.UTC(year, month, 1 + ((weekday - firstDow + 7) % 7) + (week - 1) * 7);
}

// The most recent rotation day (UTC date) on or before `now`, as YYYY-MM-DD.
export function periodStart(now: Date, schedule: Schedule): string {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const today = Date.UTC(y, m, now.getUTCDate());
  let start: number;
  if (schedule.mode === "weekly") {
    start = today - ((now.getUTCDay() - schedule.weekday + 7) % 7) * DAY_MS;
  } else {
    start = nthWeekday(y, m, schedule.weekday, schedule.week);
    if (start > today) start = nthWeekday(y, m - 1, schedule.weekday, schedule.week);
  }
  return new Date(start).toISOString().slice(0, 10);
}

// A new key means a new assignment period.
export function periodKey(now: Date, schedule: Schedule): string {
  return periodStart(now, schedule);
}

// The next rotation day strictly after today (UTC), as YYYY-MM-DD.
export function nextPeriodStart(now: Date, schedule: Schedule): string {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const today = Date.UTC(y, m, now.getUTCDate());
  let next: number;
  if (schedule.mode === "weekly") {
    next = today + (((schedule.weekday - now.getUTCDay() + 7) % 7) || 7) * DAY_MS;
  } else {
    next = nthWeekday(y, m, schedule.weekday, schedule.week);
    if (next <= today) next = nthWeekday(y, m + 1, schedule.weekday, schedule.week);
  }
  return new Date(next).toISOString().slice(0, 10);
}

// True when assignedAt is strictly after the date six calendar months before now (month-end clamped).
export function isWithinSixMonths(assignedAt: string, now: Date): boolean {
  const at = Date.parse(assignedAt);
  if (Number.isNaN(at)) throw new RangeError("assignedAt must be a date string");
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() - 6;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cutoff = Date.UTC(
    y, m, Math.min(now.getUTCDate(), lastDay),
    now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds(), now.getUTCMilliseconds(),
  );
  return at > cutoff;
}
