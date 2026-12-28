import { describe, expect, it } from "vitest";
import { LEARN_MODULES, ERROR_GUIDE, type Block } from "@/content/learn";
import { validateSpec } from "@/lib/validateSpec";
import { REMEDIATION_CARDS } from "@/plugins/remediationPlugin";
import { DIAGRAMS } from "@/lib/diagrams";
import { SKILL_ORDER } from "@/lib/skills";
import { TAG_SKILLS } from "@/lib/errorSkills";
import type { ErrorTag } from "@/core/types";

const blocks = (): Block[] => LEARN_MODULES.flatMap((m) => m.sections.flatMap((s) => s.blocks));

describe("Learn content integrity", () => {
  it("has ten modules and unique section ids", () => {
    expect(LEARN_MODULES.length).toBe(10);
    const ids = LEARN_MODULES.flatMap((m) => m.sections.map((s) => `${m.id}/${s.id}`));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(25);
  });

  it("every section has prose plus at least one interactive block", () => {
    for (const m of LEARN_MODULES) for (const s of m.sections) {
      const interactive = s.blocks.some((b) => ["stepper", "try", "checkpoint", "mermaid", "foundations-check"].includes(b.type));
      expect(interactive, `${m.id}/${s.id}`).toBe(true);
      expect(s.blocks.some((b) => b.type === "p" || b.type === "callout" || b.type === "list"), `${m.id}/${s.id}`).toBe(true);
    }
  });

  it("every stepper and try-it spec is a valid spec", () => {
    for (const b of blocks()) {
      if (b.type === "stepper" || b.type === "try") expect(() => validateSpec(b.spec)).not.toThrow();
    }
  });

  it("every checkpoint refers to real skills and every mermaid key exists", () => {
    for (const b of blocks()) {
      if (b.type === "checkpoint") for (const s of b.skills) expect(SKILL_ORDER).toContain(s);
      if (b.type === "mermaid") expect(DIAGRAMS[b.chart]).toBeTruthy();
    }
  });

  it("the x4 rightmost-column note is present in the Learn text", () => {
    const text = JSON.stringify(blocks());
    expect(text).toContain("The rightmost column is (10 − d) plus 5 when d is odd");
  });

  it("every error tag has a guide entry, a remediation card and a skill mapping", () => {
    const tags: ErrorTag[] = ["missed_odd_plus_5", "halving_remainder_error", "wrong_rule_formula", "neighbor_misalignment", "ut_pair_window_error", "digit_sum_mismatch"];
    for (const t of tags) {
      expect(ERROR_GUIDE.some((g) => g.tag === t), t).toBe(true);
      expect(REMEDIATION_CARDS[t], t).toBeTruthy();
      expect(TAG_SKILLS[t].length, t).toBeGreaterThan(0);
    }
  });
});
