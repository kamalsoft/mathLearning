import { describe, expect, it } from "vitest";
import { bannersFor } from "@/lib/banners";
import { DEFAULT_RULES, type RulesConfig } from "@/lib/rules";
import { initialState } from "@/lib/state";
import { emptyProgress, SKILL_ORDER, SKILL_STAGE } from "@/lib/skills";
import type { LearnerState } from "@/core/types";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const stage1 = SKILL_ORDER.filter((s) => SKILL_STAGE[s] === 1);

describe("bannersFor", () => {
  it("a fresh account gets a keep-going banner and the first gate reason", () => {
    const banners = bannersFor(initialState(NOW), DEFAULT_RULES, NOW);
    expect(banners.find((b) => b.id === "keep-going")).toMatchObject({ tone: "info", text: "Keep going: 10 skills to master for Stage 2" });
    expect(banners.find((b) => b.id === "gate-2")?.text).toBe("Gate: what is missing for Stage 2: 20 drills short of 20 attempts for x2");
  });

  it("announces a stage unlock when the newest unlocked skill starts a new stage", () => {
    const s: LearnerState = { ...initialState(NOW), unlocked: [...stage1, "eleven_add"] };
    const banners = bannersFor(s, DEFAULT_RULES, NOW);
    expect(banners).toContainEqual(expect.objectContaining({ id: "stage-unlocked-2", tone: "success", text: "Stage 2 unlocked" }));
    expect(banners.find((b) => b.id === "keep-going")).toBeUndefined();
  });

  it("raises a decay warning for a skill not practised for 72+ hours", () => {
    const old = new Date(NOW.getTime() - 4 * 86400000).toISOString();
    const s: LearnerState = { ...initialState(NOW), skills: { x2: { ...emptyProgress(), attempts: 3, correct: 3, last20: [true, true, true], lastPracticedAt: old, dueAt: old, box: 1 } } };
    const banners = bannersFor(s, DEFAULT_RULES, NOW);
    expect(banners).toContainEqual(expect.objectContaining({
      id: "decay-x2", tone: "warning", text: "Decay alert: review x2 (not practised for 72+ hours)", action: { label: "Review now", target: "practice" },
    }));
  });

  it("shows the strict gate reason when the admin rules are not met", () => {
    const rules: RulesConfig = { ...DEFAULT_RULES, stages: [{ ...DEFAULT_RULES.stages[0], minAttemptsPerSkill: 50 }, ...DEFAULT_RULES.stages.slice(1)] as RulesConfig["stages"] };
    const s: LearnerState = { ...initialState(NOW), skills: { x2: { ...emptyProgress(), attempts: 20, correct: 20, last20: Array(20).fill(true) } } };
    const gate = bannersFor(s, rules, NOW).find((b) => b.id === "gate-2");
    expect(gate?.text).toBe("Gate: what is missing for Stage 2: 30 drills short of 50 attempts for x2");
  });
});
