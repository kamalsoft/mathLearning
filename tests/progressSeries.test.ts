import { describe, expect, it } from "vitest";
import { isoWeekLabel, weeklySeries } from "@/lib/progressSeries";
import { summarizeAttempt, type AttemptSummary, type QuizItemResult } from "@/lib/reportScoring";

const item = (correct: boolean, latencyMs: number): QuizItemResult => ({ skill: "x2", correct, latencyMs, errorTag: null, expected: "1", submitted: "1" });
const attempt = (at: string, items: QuizItemResult[]): AttemptSummary => summarizeAttempt(items, null, at, at);

describe("isoWeekLabel", () => {
  it("uses ISO week-year at the year boundary", () => {
    expect(isoWeekLabel(new Date("2026-12-28T00:00:00Z"))).toBe("2026-W53");
    expect(isoWeekLabel(new Date("2027-01-01T00:00:00Z"))).toBe("2026-W53");
    expect(isoWeekLabel(new Date("2027-01-04T00:00:00Z"))).toBe("2027-W01");
  });
});

describe("weeklySeries", () => {
  it("returns nothing for no attempts", () => {
    expect(weeklySeries([])).toEqual([]);
  });

  it("groups attempts by ISO week in chronological order", () => {
    const series = weeklySeries([
      attempt("2026-12-30T09:00:00Z", [item(true, 2000)]),
      attempt("2026-12-08T09:00:00Z", [item(false, 4000)]),
    ]);
    expect(series.map((p) => p.label)).toEqual(["2026-W50", "2026-W53"]);
  });

  it("weights accuracy by item count and pools latency for the median", () => {
    const series = weeklySeries([
      attempt("2026-12-08T09:00:00Z", [item(true, 1000), item(true, 2000), item(true, 3000)]),
      attempt("2026-12-09T09:00:00Z", [item(false, 5000)]),
    ]);
    expect(series).toEqual([{ label: "2026-W50", accuracy: 0.75, medianSec: 2.5 }]);
  });
});
