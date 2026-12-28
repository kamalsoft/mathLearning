import { describe, expect, it } from "vitest";
import { LEARN_MODULES } from "@/content/learn";
import { FOUNDATIONS_GATE_TEXT, LEARN_ORDER, MODULE_SECTION, completedLine, firstOpenModule, gateTargetText, learnChain, lessonLine, moduleProgress, moduleStatuses, sortByLearnOrder } from "@/lib/learnOrder";
import { DEFAULT_RULES } from "@/lib/rules";
import { SECTION_TITLES, lockedSentence, sectionStatuses, type SectionStatus } from "@/lib/sections";
import { initialState } from "@/lib/state";

// Section statuses built directly, so the tests do not depend on mastery data.
const sections = (complete: number[], current?: number): SectionStatus[] =>
  SECTION_TITLES.map((title, k) => {
    const status: SectionStatus["status"] = complete.includes(k) ? "complete" : k === current ? "current" : "locked";
    const open = status !== "locked";
    return { index: k, title, status, statusText: status, lockedText: open ? null : lockedSentence(k) };
  });

describe("learn order", () => {
  it("covers every learn module exactly once, in the section order", () => {
    expect(LEARN_ORDER).toEqual(LEARN_MODULES.map((m) => m.id));
    for (const id of LEARN_ORDER) expect(MODULE_SECTION[id]).toBeGreaterThanOrEqual(0);
  });

  it("starts at foundations when nothing is complete", () => {
    expect(firstOpenModule({})).toBe("foundations");
  });

  it("starts a Stage 2 learner at stage2 when Foundations, its assessment and Tiers 1 to 3 are complete", () => {
    const progress = { foundations: true, assessment: true, tier1: true, tier2: true, tier3: true };
    expect(firstOpenModule(progress)).toBe("stage2");
  });

  it("returns the last module when everything is complete", () => {
    expect(firstOpenModule(Object.fromEntries(LEARN_ORDER.map((id) => [id, true])))).toBe("assessment");
  });

  it("derives module completion from section completion", () => {
    const p = moduleProgress(sections([0, 1]));
    expect(p.foundations).toBe(true);
    expect(p.tier3).toBe(true);
    expect(p.stage2).toBe(false);
  });

  it("labels statuses Complete, Current, Open or Locked, with the gate as the locked reason", () => {
    const statuses = moduleStatuses(sections([0, 1], 2));
    expect(statuses.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const byId = Object.fromEntries(statuses.map((s) => [s.id, s]));
    expect(byId.foundations).toMatchObject({ status: "complete", statusText: "Complete", reason: null });
    expect(byId.tier3).toMatchObject({ status: "complete" });
    expect(byId.stage2).toMatchObject({ status: "current", statusText: "Current", reason: null });
    expect(byId.stage3).toMatchObject({ status: "locked", statusText: "Locked" });
    expect(byId.stage3.reason).toBe("Complete Stage 2 to open Stage 3");
    expect(byId.errors.reason).toMatch(/^Complete /);
  });

  it("lists the Foundations assessment as its own module 10, at the end after Errors and Remediations", () => {
    expect(LEARN_ORDER).toEqual(["foundations", "tier1", "tier2", "tier3", "stage2", "stage3", "stage4", "stage5", "errors", "assessment"]);
    const byId = Object.fromEntries(moduleStatuses(sections([])).map((m) => [m.id, m]));
    expect(byId.foundations.number).toBe(1);
    expect(byId.tier1.number).toBe(2);
    expect(byId.errors.number).toBe(9);
    expect(byId.assessment.number).toBe(10);
  });

  it("points Stage 1 at the assessment module at the end of the page, and keeps it locked until the assessment passes", () => {
    const fresh = Object.fromEntries(moduleStatuses(sectionStatuses(initialState(new Date(0)))).map((m) => [m.id, m]));
    expect(fresh.tier1).toMatchObject({ status: "locked", statusText: "Locked", reason: FOUNDATIONS_GATE_TEXT });
    expect(FOUNDATIONS_GATE_TEXT).toBe("Complete the Foundations check (Module 10, at the end of this page) to open Stage 1");
    const passedState = { ...initialState(new Date(0)), sections: { foundationsCheck: { correct: 8, total: 10, attempts: 1, passed: true, passedAt: "2026-01-01T00:00:00.000Z" } } };
    const passed = Object.fromEntries(moduleStatuses(sectionStatuses(passedState)).map((m) => [m.id, m]));
    expect(passed.tier1.status).not.toBe("locked");
    expect(passed.tier1.reason).toBeNull();
  });

  it("shows the assessment as Open while the lessons are unread (lesson reading is not tracked), Complete once the check passes, and never Locked", () => {
    const open = Object.fromEntries(moduleStatuses(sections([], 0)).map((m) => [m.id, m]));
    expect(open.assessment).toMatchObject({ status: "open", statusText: "Open", reason: null });
    const passed = Object.fromEntries(moduleStatuses(sections([0], 1)).map((m) => [m.id, m]));
    expect(passed.assessment).toMatchObject({ status: "complete", statusText: "Complete" });
    expect(passed.foundations).toMatchObject({ status: "complete" });
  });

  it("keeps Errors and Remediations Locked until Stage 5 is complete, with the plain reason", () => {
    const fresh = Object.fromEntries(moduleStatuses(sectionStatuses(initialState(new Date(0)))).map((m) => [m.id, m]));
    expect(fresh.errors).toMatchObject({ status: "locked", statusText: "Locked" });
    expect(fresh.errors.reason).toBe("Complete Stage 5 to open Errors and Remediations");
    const beforeStage5 = Object.fromEntries(moduleStatuses(sections([0, 1, 2, 3, 4], 5)).map((m) => [m.id, m]));
    expect(beforeStage5.errors).toMatchObject({ status: "locked", reason: "Complete Stage 5 to open Errors and Remediations" });
  });

  it("marks a readable section that is not the current one as Open", () => {
    const s = sections([0], 1);
    s[3] = { ...s[3], status: "open", lockedText: null };
    const byId = Object.fromEntries(moduleStatuses(s).map((m) => [m.id, m]));
    expect(byId.stage3).toMatchObject({ status: "open", statusText: "Open", reason: null });
  });

  it("shows a missing section status as Open with no reason", () => {
    const byId = Object.fromEntries(moduleStatuses([]).map((m) => [m.id, m]));
    expect(byId.stage4).toMatchObject({ status: "open", statusText: "Open", reason: null });
  });

  it("sorts modules into learn order, with unknown ids last", () => {
    const shuffled = [{ id: "errors" }, { id: "unknown" }, { id: "foundations" }, { id: "stage2" }];
    expect(sortByLearnOrder(shuffled).map((m) => m.id)).toEqual(["foundations", "stage2", "errors", "unknown"]);
  });
});

describe("lesson line", () => {
  it("says the lesson is open and the practice locked, with the plain reason", () => {
    // Foundations not yet complete: Foundations is the current module and Stage 1 is locked by the gate.
    const tier1 = moduleStatuses(sections([])).find((m) => m.id === "tier1");
    expect(tier1?.status).toBe("locked");
    expect(lessonLine(tier1)).toBe(`Lesson open · Practice locked. ${tier1?.reason}.`);
    expect(lessonLine(tier1)).toContain("Complete the Foundations check (Module 10, at the end of this page) to open Stage 1");
  });

  it("shows nothing for a module that is open, current or complete", () => {
    const byId = Object.fromEntries(moduleStatuses(sections([0], 1)).map((m) => [m.id, m]));
    expect(lessonLine(byId.tier1)).toBeNull();
    expect(lessonLine(byId.foundations)).toBeNull();
    expect(lessonLine(undefined)).toBeNull();
  });
});

describe("learn order never shows a module Complete ahead of an earlier section (BUG-020)", () => {
  it("a fresh learner: only Foundations is Current, and no later module is Complete or Current", () => {
    const statuses = sectionStatuses(initialState(new Date("2026-12-28T10:00:00.000Z")));
    const byId = Object.fromEntries(moduleStatuses(statuses).map((m) => [m.id, m]));
    expect(byId.foundations.status).toBe("current");
    expect(byId.tier1.status).toBe("locked");
    expect(byId.errors.status).toBe("locked");
    expect(Object.values(byId).filter((m) => m.status === "complete")).toHaveLength(0);
  });
});

describe("learn sequence and completed line (locked modules are not listed)", () => {
  it("a fresh learner reads Foundations, then the assessment, and the sequence stops before Stage 1", () => {
    const chain = learnChain(moduleStatuses(sectionStatuses(initialState(new Date(0)))));
    expect(chain.ids).toEqual(["foundations", "assessment"]);
    expect(chain.nextLocked).toBe(true);
  });

  it("opens Stage 1 once Foundations is complete, and stops before Stage 2", () => {
    const chain = learnChain(moduleStatuses(sections([0], 1)));
    expect(chain.ids).toEqual(["foundations", "assessment", "tier1", "tier2", "tier3"]);
    expect(chain.nextLocked).toBe(true);
  });

  it("is not locked at the end when every module is open (demo, or no statuses yet)", () => {
    expect(learnChain([])).toEqual({ ids: ["foundations", "assessment", "tier1", "tier2", "tier3", "stage2", "stage3", "stage4", "stage5", "errors"], nextLocked: false });
  });

  it("says nothing complete when nothing is complete, and names finished sections in order", () => {
    expect(completedLine(moduleStatuses(sections([])))).toBeNull();
    expect(completedLine(moduleStatuses(sections([0, 1])))).toBe("Completed: Foundations, Stage 1");
    expect(completedLine(moduleStatuses(sections([0, 1, 2, 3, 4, 5, 6])))).toBe("Completed: Foundations, Stage 1, Stage 2, Stage 3, Stage 4, Stage 5, Errors and Remediations");
  });

  it("states the accuracy target of the stage before a locked module, from the rules", () => {
    expect(gateTargetText(undefined, "stage2")).toBe("Stage 1 is complete at 90% over your last 20 answers for each skill.");
    expect(gateTargetText(DEFAULT_RULES, "errors")).toBe("Stage 5 is complete at 90% over your last 20 answers for each skill.");
    const custom = { ...DEFAULT_RULES, stages: [DEFAULT_RULES.stages[0], { ...DEFAULT_RULES.stages[1], masteryThreshold: 0.85, masteryWindow: 10 }, ...DEFAULT_RULES.stages.slice(2)] } as typeof DEFAULT_RULES;
    expect(gateTargetText(custom, "stage3")).toBe("Stage 2 is complete at 85% over your last 10 answers for each skill.");
  });

  it("has no accuracy target for the Foundations-gated Stage 1 or for open modules", () => {
    expect(gateTargetText(undefined, "tier1")).toBeNull();
    expect(gateTargetText(undefined, "foundations")).toBeNull();
  });
});
