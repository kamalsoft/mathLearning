// BUG-007: uniquenessSince() overflows the month (Aug 31 - 6 months = "Feb 31" = Mar 3), so the six-month window is too short.
import { describe, expect, it } from "vitest";
import { isWithinSixMonths } from "../../src/lib/assignmentSchedule";
import { uniquenessSince } from "../../src/lib/assignmentTracking";

describe("BUG-007 six-month uniqueness window", () => {
  it("clamps the window start to the last day of February (matches isWithinSixMonths)", () => {
    expect(uniquenessSince(new Date("2026-08-31T10:00:00.000Z"))).toBe("2026-02-28T10:00:00.000Z");
  });

  it("keeps a template assigned on 1 March inside the window on 31 August", () => {
    const now = new Date("2026-08-31T10:00:00.000Z");
    expect(isWithinSixMonths("2026-03-01T00:00:00.000Z", now)).toBe(true);
    expect(Date.parse("2026-03-01T00:00:00.000Z")).toBeGreaterThanOrEqual(Date.parse(uniquenessSince(now)));
  });
});
