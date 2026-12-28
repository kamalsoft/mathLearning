import { describe, expect, it } from "vitest";
import { dailyPlan, PLAN_ITEMS, PLAN_MINUTES } from "@/lib/dailyPlan";
import { initialState } from "@/lib/state";
import { emptyProgress, type SkillProgress } from "@/lib/skills";
import type { LearnerState } from "@/core/types";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const mastered = (dueAt: string | null): SkillProgress => ({ ...emptyProgress(), attempts: 20, last20: Array(20).fill(true), dueAt });

describe("dailyPlan", () => {
  it("returns a 10-minute, 15-item plan on week 1 with no reminder", () => {
    const plan = dailyPlan(initialState(NOW), NOW);
    expect(plan).toMatchObject({ minutes: PLAN_MINUTES, items: PLAN_ITEMS, week: 1, mod9Reminder: false, requeued: [], dueReviews: [], activeSkill: "x2" });
  });

  it("turns on the mod-9 reminder from week 3", () => {
    const state = { ...initialState(NOW), startedOn: "2026-12-14" };
    expect(dailyPlan(state, NOW).week).toBe(3);
    expect(dailyPlan(state, NOW).mod9Reminder).toBe(true);
  });

  it("turns on the mod-9 reminder when a stage-2+ skill is unlocked", () => {
    const state: LearnerState = { ...initialState(NOW), unlocked: ["x2", "eleven_add"] };
    expect(dailyPlan(state, NOW).mod9Reminder).toBe(true);
  });

  it("lists idle skills as requeued and mastered skills past their due date as reviews", () => {
    const state: LearnerState = {
      ...initialState(NOW),
      unlocked: ["x2", "x11"],
      skills: {
        x2: { ...emptyProgress(), attempts: 3, last20: [true], lastPracticedAt: "2026-12-20T10:00:00.000Z" },
        x11: mastered("2026-12-27T00:00:00.000Z"),
      },
    };
    const plan = dailyPlan(state, NOW);
    expect(plan.requeued).toEqual(["x2"]);
    expect(plan.dueReviews).toEqual(["x11"]);
    expect(plan.activeSkill).toBe("x2");
  });

  it("does not list a mastered review that is not yet due", () => {
    const state: LearnerState = { ...initialState(NOW), unlocked: ["x2", "x11"], skills: { x2: mastered("2027-01-10T00:00:00.000Z") } };
    expect(dailyPlan(state, NOW).dueReviews).toEqual([]);
  });
});
