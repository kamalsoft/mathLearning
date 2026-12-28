import { describe, expect, it } from "vitest";
import { LEARN_MODULES } from "@/content/learn";
import { courseOutlineRows, type OutlineRow } from "@/lib/courseOutline";
import { FOUNDATIONS_GATE_TEXT, lessonSequence, learnChain, moduleStatuses, sortByLearnOrder } from "@/lib/learnOrder";
import { DEFAULT_RULES } from "@/lib/rules";
import { sectionStatuses } from "@/lib/sections";
import { initialState } from "@/lib/state";

const fresh = moduleStatuses(sectionStatuses(initialState(new Date(0)), DEFAULT_RULES));
const modules = sortByLearnOrder(LEARN_MODULES);
function rows(opts: { statuses?: typeof fresh; ids?: string[]; viewed?: string; section?: number } = {}): OutlineRow[] {
  const statuses = opts.statuses ?? fresh;
  const mods = opts.ids ? modules.filter((m) => opts.ids!.includes(m.id)) : modules;
  const chain = learnChain(statuses, mods.map((m) => m.id));
  const viewed = opts.viewed ?? "foundations";
  return courseOutlineRows({ modules: mods, statuses, sequence: lessonSequence(chain.ids, mods), viewedId: viewed, viewedSection: opts.section ?? 0 });
}

describe("course outline rows", () => {
  it("statuses match learnOrder for every module", () => {
    const byId = Object.fromEntries(rows().map((r) => [r.id, r]));
    for (const s of fresh) expect(byId[s.id]).toMatchObject({ status: s.status, statusText: s.statusText, reason: s.reason });
    expect(byId.foundations.statusText).toBe("Current");
    expect(byId.tier1.statusText).toBe("Locked");
  });

  it("gives a locked row its reason and no action", () => {
    const tier1 = rows().find((r) => r.id === "tier1")!;
    expect(tier1.reason).toBe(FOUNDATIONS_GATE_TEXT);
    expect(tier1.action).toBeNull();
    expect(tier1.lessons).toEqual([]);
  });

  it("keeps real module numbers and applies the demo filter", () => {
    const demo = rows({ ids: ["tier1", "stage3"] });
    expect(demo.map((r) => r.id)).toEqual(["tier1", "stage3"]);
    expect(demo.map((r) => r.number)).toEqual([2, 6]);
  });

  it("lists lessons only under the viewed module, and marks the current one with no action", () => {
    const out = rows({ viewed: "foundations", section: 1 });
    const foundations = out.find((r) => r.id === "foundations")!;
    expect(foundations.lessons.map((l) => l.status)).toEqual(["Open", "Current", "Open"]);
    expect(foundations.lessons[1]).toMatchObject({ current: true, action: null });
    expect(foundations.lessons[0].action).toEqual({ moduleId: "foundations", sectionIndex: 0 });
    expect(out.filter((r) => r.id !== "foundations").every((r) => r.lessons.length === 0)).toBe(true);
  });

  it("never gives a read-only row an action except an open module or an open lesson", () => {
    for (const r of rows()) {
      if (r.status === "locked") expect(r.action).toBeNull();
      for (const l of r.lessons) if (l.status === "Locked") expect(l.action).toBeNull();
    }
  });
});
