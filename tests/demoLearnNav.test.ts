import { describe, expect, it } from "vitest";
import { LEARN_MODULES } from "@/content/learn";
import { completedLine, learnChain, lessonSequence, moduleStatuses, sortByLearnOrder } from "@/lib/learnOrder";
import { DEFAULT_RULES } from "@/lib/rules";
import { sectionStatuses } from "@/lib/sections";
import { initialState } from "@/lib/state";

// A demo visitor ticked Tier 1 and Stage 3 only. Demo accounts are never gated, so every ticked module is open.
const TICKED = ["tier1", "stage3"];
const visible = sortByLearnOrder(LEARN_MODULES.filter((m) => TICKED.includes(m.id)));
const statuses = moduleStatuses(sectionStatuses(initialState(new Date(0)), DEFAULT_RULES, undefined, true));

describe("demo Learn navigation", () => {
  it("walks only the ticked modules, in learn order", () => {
    const chain = learnChain(statuses, TICKED);
    expect(chain.ids).toEqual(["tier1", "stage3"]);
    const seq = lessonSequence(chain.ids, visible);
    expect(new Set(seq.map(([id]) => id))).toEqual(new Set(TICKED));
  });

  it("Next from the last ticked lesson of Tier 1 goes to Stage 3, never to an unticked module", () => {
    const seq = lessonSequence(learnChain(statuses, TICKED).ids, visible);
    const lastTier1 = seq.findIndex(([id]) => id === "stage3") - 1;
    expect(seq[lastTier1][0]).toBe("tier1");
    expect(seq[lastTier1 + 1]).toEqual(["stage3", 0]);
  });

  it("Previous from the first lesson of Stage 3 goes back to Tier 1, not Stage 2", () => {
    const seq = lessonSequence(learnChain(statuses, TICKED).ids, visible);
    const first3 = seq.findIndex(([id]) => id === "stage3");
    expect(seq[first3 - 1][0]).toBe("tier1");
  });

  it("never lists an unticked module, even when the full course is passed in", () => {
    const full = lessonSequence(learnChain(statuses).ids, sortByLearnOrder(LEARN_MODULES));
    expect(full.some(([id]) => id === "stage2")).toBe(true);
    const demoOnly = lessonSequence(learnChain(statuses, TICKED).ids, visible);
    expect(demoOnly.every(([id]) => TICKED.includes(id))).toBe(true);
  });

  it("counts and the Completed line ignore unticked modules", () => {
    const done = moduleStatuses(sectionStatuses({ ...initialState(new Date(0)), sections: { foundationsCheck: { correct: 10, total: 10, attempts: 1, passed: true, passedAt: "2026-01-01T00:00:00.000Z" } } }, DEFAULT_RULES, undefined, true));
    expect(completedLine(done, TICKED)).toBeNull();
    expect(completedLine(done)).toBe("Completed: Foundations");
  });
});
