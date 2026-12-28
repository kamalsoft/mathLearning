// Server-issued Foundations sets: answers stay server-side, a set grades once, and it expires.
import { describe, expect, it } from "vitest";
import { expectedAnswer } from "@/lib/grading";
import { SET_TTL_MS, gradeSet, issueSet } from "@/lib/foundationsSets";
import { FOUNDATIONS_ITEMS } from "@/lib/sections";

const NOW = Date.parse("2026-12-28T10:00:00.000Z");

describe("foundations sets", () => {
  it("issues ten items with no answer field", () => {
    const { specs } = issueSet("u-items", NOW);
    expect(specs).toHaveLength(FOUNDATIONS_ITEMS);
    expect(JSON.stringify(specs)).not.toMatch(/expected|answer/);
  });

  it("grades each item against the stored spec", () => {
    const { setId, specs } = issueSet("u-grade", NOW);
    const answers = specs.map((s, i) => (i < 8 ? expectedAnswer(s) : "-1"));
    expect(gradeSet("u-grade", setId, answers, NOW)).toEqual({ ok: true, correct: 8 });
  });

  it("refuses a second grading of the same set with 409", () => {
    const { setId, specs } = issueSet("u-twice", NOW);
    const answers = specs.map((s) => expectedAnswer(s));
    expect(gradeSet("u-twice", setId, answers, NOW).ok).toBe(true);
    expect(gradeSet("u-twice", setId, answers, NOW)).toMatchObject({ ok: false, status: 409 });
  });

  it("refuses an expired set with 422", () => {
    const { setId, specs } = issueSet("u-expiry", NOW);
    const answers = specs.map((s) => expectedAnswer(s));
    expect(gradeSet("u-expiry", setId, answers, NOW + SET_TTL_MS + 1)).toMatchObject({ ok: false, status: 422 });
  });

  it("refuses another learner's set with 422", () => {
    const { setId, specs } = issueSet("u-owner", NOW);
    expect(gradeSet("u-other", setId, specs.map((s) => expectedAnswer(s)), NOW)).toMatchObject({ ok: false, status: 422 });
  });
});
