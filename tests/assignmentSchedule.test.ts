import { describe, expect, it } from "vitest";
import { DEFAULT_SCHEDULE, ScheduleError, isWithinSixMonths, periodKey, periodStart, validateSchedule } from "@/lib/assignmentSchedule";

// 2026-01-01 is a Thursday.
const at = (iso: string) => new Date(iso);

describe("weekly Thursday rotation", () => {
  it("defaults to weekly Thursday", () => {
    expect(DEFAULT_SCHEDULE).toEqual({ mode: "weekly", weekday: 4 });
  });

  it("on a Wednesday uses the previous Thursday", () => {
    expect(periodKey(at("2026-01-14T12:00:00Z"), DEFAULT_SCHEDULE)).toBe("2026-01-08");
  });

  it("on a Thursday starts a new period that day", () => {
    expect(periodKey(at("2026-01-15T00:00:00Z"), DEFAULT_SCHEDULE)).toBe("2026-01-15");
    expect(periodKey(at("2026-01-15T23:59:59Z"), DEFAULT_SCHEDULE)).toBe("2026-01-15");
  });

  it("keeps the same key across the week and changes at the next Thursday", () => {
    expect(periodKey(at("2026-01-09T10:00:00Z"), DEFAULT_SCHEDULE)).toBe("2026-01-08");
    expect(periodKey(at("2026-01-14T23:00:00Z"), DEFAULT_SCHEDULE)).toBe("2026-01-08");
    expect(periodKey(at("2026-01-15T00:00:00Z"), DEFAULT_SCHEDULE)).not.toBe("2026-01-08");
  });
});

describe("monthly 2nd Thursday rotation", () => {
  const monthly = { mode: "monthly" as const, weekday: 4, week: 2 };

  it("before this month's 2nd Thursday uses last month's", () => {
    // 2026-01-08 is the 2nd Thursday of January; 2026-01-07 is before it, so the Dec 2025 one (Dec 11) applies.
    expect(periodStart(at("2026-01-07T12:00:00Z"), monthly)).toBe("2025-12-11");
  });

  it("on or after this month's 2nd Thursday uses this month's", () => {
    expect(periodStart(at("2026-01-08T00:00:00Z"), monthly)).toBe("2026-01-08");
    expect(periodStart(at("2026-01-20T12:00:00Z"), monthly)).toBe("2026-01-08");
  });
});

describe("validateSchedule", () => {
  it("accepts valid schedules", () => {
    expect(validateSchedule({ mode: "weekly", weekday: 4 })).toEqual({ mode: "weekly", weekday: 4 });
    expect(validateSchedule({ mode: "monthly", weekday: 4, week: 2 })).toEqual({ mode: "monthly", weekday: 4, week: 2 });
  });

  it("rejects bad input with field errors", () => {
    const bad: unknown[] = [
      null, "weekly", [],
      { mode: "daily", weekday: 4 },
      { mode: "weekly", weekday: 7 },
      { mode: "weekly", weekday: 4.5 },
      { mode: "weekly", weekday: 4, week: 2 },
      { mode: "monthly", weekday: 4 },
      { mode: "monthly", weekday: 4, week: 5 },
      { mode: "weekly", weekday: 4, extra: true },
    ];
    for (const raw of bad) expect(() => validateSchedule(raw)).toThrow(ScheduleError);
  });

  it("reports the offending fields", () => {
    try {
      validateSchedule({ mode: "monthly", weekday: 9, week: 0 });
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ScheduleError);
      expect(Object.keys((e as ScheduleError).fields).sort()).toEqual(["week", "weekday"]);
    }
  });
});

describe("isWithinSixMonths", () => {
  const now = at("2026-08-31T12:00:00Z"); // six months back clamps to 2026-02-28 12:00 UTC

  it("is true for an assignment less than six months old", () => {
    expect(isWithinSixMonths("2026-03-01T00:00:00Z", now)).toBe(true);
    expect(isWithinSixMonths("2026-08-30T00:00:00Z", now)).toBe(true);
  });

  it("is false exactly six months back and older", () => {
    expect(isWithinSixMonths("2026-02-28T12:00:00Z", now)).toBe(false);
    expect(isWithinSixMonths("2026-01-01T00:00:00Z", now)).toBe(false);
  });

  it("is true one millisecond after the boundary", () => {
    expect(isWithinSixMonths("2026-02-28T12:00:00.001Z", now)).toBe(true);
  });

  it("throws on an invalid date", () => {
    expect(() => isWithinSixMonths("not a date", now)).toThrow(RangeError);
  });
});
