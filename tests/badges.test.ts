import { describe, expect, it } from "vitest";
import { badgesFor } from "@/lib/badges";
import { initialState } from "@/lib/state";
import { SKILL_ORDER, SKILL_STAGE, type SkillId } from "@/lib/skills";
import { emptyProgress } from "@/lib/skills";
import type { LearnerState } from "@/core/types";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const get = (list: ReturnType<typeof badgesFor>, id: string) => list.find((b) => b.id === id)!;

describe("badgesFor", () => {
  it("returns at most eight badges with unique ids, all unearned on a fresh account", () => {
    const list = badgesFor(initialState(NOW));
    expect(list.length).toBeLessThanOrEqual(8);
    expect(new Set(list.map((b) => b.id)).size).toBe(list.length);
    expect(list.every((b) => !b.earned)).toBe(true);
  });

  it("Stage 1 complete is earned only when every stage-1 skill is mastered", () => {
    const full = (skills: SkillId[]): LearnerState => {
      const base = initialState(NOW);
      const map = Object.fromEntries(skills.map((s) => [s, { ...emptyProgress(), attempts: 20, correct: 20, last20: Array(20).fill(true) }]));
      return { ...base, skills: map };
    };
    const stage1 = SKILL_ORDER.filter((s) => SKILL_STAGE[s] === 1);
    expect(get(badgesFor(full(stage1)), "stage1").earned).toBe(true);
    expect(get(badgesFor(full(stage1.slice(1))), "stage1")).toMatchObject({ earned: false, progressText: "9 of 10 skills mastered" });
  });

  it("speed badge needs ten timed drills with a median under 8 s", () => {
    const s = (ms: number, n = 10): LearnerState => ({ ...initialState(NOW), recentLatencyMs: Array(n).fill(ms) });
    expect(get(badgesFor(s(7000)), "speed").earned).toBe(true);
    expect(get(badgesFor(s(9000)), "speed").earned).toBe(false);
    expect(get(badgesFor(s(4000, 9)), "speed").earned).toBe(false);
  });

  it("zero-hint streak 10 and mod-9 habit use their thresholds", () => {
    expect(get(badgesFor({ ...initialState(NOW), bestZeroHintStreak: 10 }), "zero_hint_10").earned).toBe(true);
    expect(get(badgesFor({ ...initialState(NOW), bestZeroHintStreak: 9 }), "zero_hint_10").earned).toBe(false);
    const mod9 = (checks: number): LearnerState => ({
      ...initialState(NOW),
      unlocked: ["x2", "eleven_add"],
      skills: { eleven_add: { ...emptyProgress(), attempts: 20, correct: 20, last20: Array(20).fill(true), mod9Checks: checks } },
    });
    expect(get(badgesFor(mod9(16)), "mod9_habit").earned).toBe(true);
    expect(get(badgesFor(mod9(15)), "mod9_habit").earned).toBe(false);
  });
});
