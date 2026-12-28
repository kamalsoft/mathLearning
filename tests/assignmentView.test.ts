import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/state";
import { buildAssignment } from "@/lib/assignments";
import { awaitingReviewCount, errorTagLabel, learnerSheet, learnerWorksheet, percentSeries, worksheetFromKey } from "@/lib/assignmentView";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const assignment = buildAssignment({ state: initialState(NOW), count: 6, seed: 42, now: NOW });

describe("learnerSheet", () => {
  it("contains no answer or spec field, at the sheet or item level", () => {
    const sheet = learnerSheet(assignment) as unknown as Record<string, unknown>;
    expect(JSON.stringify(sheet)).not.toMatch(/"answer"|"spec"/);
    for (const item of sheet.items as Record<string, unknown>[]) {
      expect(Object.keys(item).sort()).toEqual(["n", "prompt", "skill"]);
    }
  });

  it("keeps the prompts, numbers and level the learner needs", () => {
    const sheet = learnerSheet(assignment);
    expect(sheet.level).toBe(assignment.level);
    expect(sheet.skills).toEqual(assignment.skills);
    expect(sheet.items.map((i) => i.n)).toEqual(assignment.items.map((i) => i.n));
    expect(sheet.items.map((i) => i.prompt)).toEqual(assignment.items.map((i) => i.prompt));
  });
});

describe("worksheetFromKey", () => {
  it("builds answer-key pages from key data, with every answer present", () => {
    const key = {
      id: assignment.id,
      title: assignment.title,
      items: assignment.items.map(({ n, skill, prompt, answer }) => ({ n, skill, prompt, answer })),
    };
    const ws = worksheetFromKey(key, assignment.seed);
    expect(ws.seed).toBe(assignment.seed);
    expect(ws.items.map((i) => i.answer)).toEqual(assignment.items.map((i) => i.answer));
    expect(ws.items.every((i) => typeof i.answer === "string" && i.answer.length > 0)).toBe(true);
  });
});

describe("learnerWorksheet", () => {
  it("has no answer property on any item, so the learner PDF cannot print one", () => {
    const ws = learnerWorksheet(learnerSheet(assignment));
    expect(ws.items.length).toBe(assignment.items.length);
    for (const item of ws.items) {
      expect("answer" in item).toBe(false);
      expect(Object.keys(item).sort()).toEqual(["n", "prompt"]);
    }
    expect(JSON.stringify(ws)).not.toMatch(/"answer"|"spec"/);
  });
});

describe("percentSeries", () => {
  it("orders submissions oldest first and maps percent to accuracy", () => {
    const series = percentSeries([
      { submittedAt: "2026-12-28T12:30:00.000Z", percent: 50 },
      { submittedAt: "2026-12-27T09:05:00.000Z", percent: 100 },
    ]);
    expect(series).toEqual([
      { label: "2026-12-27 09:05", accuracy: 1, medianSec: null },
      { label: "2026-12-28 12:30", accuracy: 0.5, medianSec: null },
    ]);
  });

  it("is empty for no submissions", () => {
    expect(percentSeries([])).toEqual([]);
  });
});

describe("awaitingReviewCount and errorTagLabel", () => {
  it("counts only submissions still awaiting review", () => {
    expect(awaitingReviewCount([{ status: "submitted" }, { status: "reviewed" }, { status: "submitted" }])).toBe(2);
  });

  it("turns an errorTag into a readable label", () => {
    expect(errorTagLabel("missed_odd_plus_5")).toBe("Missed odd plus 5");
    expect(errorTagLabel(null)).toBe("");
  });
});
