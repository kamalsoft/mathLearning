import { describe, expect, it } from "vitest";
import { FAQ } from "@/lib/faq";
import { nextUnlockText } from "@/lib/nextUnlock";
import { DEFAULT_RULES } from "@/lib/rules";
import { initialState } from "@/lib/state";
import { emptyProgress } from "@/lib/skills";

describe("Help & FAQ data", () => {
  it("has at least 8 questions, each with an answer", () => {
    expect(FAQ.length).toBeGreaterThanOrEqual(8);
    for (const item of FAQ) {
      expect(item.q.trim().length).toBeGreaterThan(0);
      expect(item.a.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("header next-unlock line", () => {
  it("states the default target in plain words", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const state = initialState(now);
    state.activeSkill = "x2";
    state.skills.x2 = { ...emptyProgress(), attempts: 25, last20: [...Array(15).fill(true), ...Array(5).fill(false)] };
    expect(nextUnlockText(state, DEFAULT_RULES)).toBe(
      "Next: ×11 (Tier 1) unlocks when you get 18 of your last 20 ×2 (Tier 1) drills right (90%). You have 15.",
    );
  });
});
