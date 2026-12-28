import { describe, expect, it } from "vitest";
import { ASSIGNMENT_BANK } from "@/lib/assignmentBank";
import { allowedTiers, selectAssignment } from "@/lib/assignmentSelect";
import { SKILL_ORDER, SKILL_STAGE } from "@/lib/skills";

const STAGE1 = SKILL_ORDER.filter((s) => SKILL_STAGE[s] === 1);
const base = { level: 1, unlockedSkills: STAGE1, seed: 42 };

describe("age and study tier rules", () => {
  it("under-13 never gets hard", () => {
    expect(allowedTiers("under-13", "college")).toEqual(["easy"]);
    for (let seed = 1; seed <= 200; seed++) {
      const { template } = selectAssignment({ ...base, seed, ageBand: "under-13", studyLevel: "college" });
      expect(template.tier).toBe("easy");
    }
  });

  it("13-17 stops at medium", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { template } = selectAssignment({ ...base, seed, ageBand: "13-17", studyLevel: "other" });
      expect(template.tier).not.toBe("hard");
    }
  });

  it("school and self-taught stop at medium even for adults", () => {
    expect(allowedTiers("25-44", "school")).toEqual(["easy", "medium"]);
    expect(allowedTiers("45+", "self-taught")).toEqual(["easy", "medium"]);
  });

  it("college can reach hard for an adult", () => {
    expect(allowedTiers("18-24", "college")).toEqual(["easy", "medium", "hard"]);
    const tiers = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      tiers.add(selectAssignment({ ...base, seed, ageBand: "18-24", studyLevel: "college" }).template.tier);
    }
    expect(tiers.has("hard")).toBe(true);
  });

  it("rejects unknown age bands", () => {
    expect(() => allowedTiers("99" as never, "college")).toThrow(RangeError);
  });
});

describe("selectAssignment", () => {
  it("only picks templates for the learner's level and unlocked skills", () => {
    const unlocked = ["x2", "x11"] as const;
    for (let seed = 1; seed <= 50; seed++) {
      const { template } = selectAssignment({ level: 1, unlockedSkills: unlocked, seed, ageBand: "18-24", studyLevel: "college" });
      expect(template.stage).toBe(1);
      expect(unlocked).toContain(template.skill);
    }
  });

  it("respects excludeIds when other templates are available", () => {
    const first = selectAssignment({ ...base, seed: 7, ageBand: "18-24", studyLevel: "college" });
    const excludeIds = [first.template.id];
    for (let seed = 1; seed <= 50; seed++) {
      const r = selectAssignment({ ...base, seed, ageBand: "18-24", studyLevel: "college", excludeIds });
      expect(r.template.id).not.toBe(first.template.id);
      expect(r.fallback).toBe(false);
    }
  });

  it("sets fallback and ignores exclusion when every eligible template is excluded", () => {
    const eligible = ASSIGNMENT_BANK.filter((t) => t.stage === 2 && t.tier === "easy" && ["eleven_add", "mod9"].includes(t.skill)).map((t) => t.id);
    const r = selectAssignment({ level: 2, unlockedSkills: ["eleven_add", "mod9"], ageBand: "under-13", studyLevel: "school", seed: 3, excludeIds: eligible });
    expect(r.fallback).toBe(true);
    expect(r.template.stage).toBe(2);
    expect(r.template.tier).toBe("easy");
  });

  it("throws when nothing is eligible", () => {
    expect(() => selectAssignment({ level: 5, unlockedSkills: [], ageBand: "18-24", studyLevel: "college", seed: 1 })).toThrow(RangeError);
  });

  it("returns items easy → complex", () => {
    const r = selectAssignment({ ...base, seed: 11, ageBand: "18-24", studyLevel: "college" });
    expect(r.items).toBe(r.template.items);
    expect(r.items.map((i) => i.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (let i = 1; i < r.items.length; i++) expect(r.items[i].complexity).toBeGreaterThanOrEqual(r.items[i - 1].complexity);
  });

  it("is deterministic for the same seed and differs across seeds", () => {
    const input = { ...base, ageBand: "18-24" as const, studyLevel: "college" as const };
    expect(selectAssignment({ ...input, seed: 99 }).template.id).toBe(selectAssignment({ ...input, seed: 99 }).template.id);
    const ids = new Set(Array.from({ length: 40 }, (_, s) => selectAssignment({ ...input, seed: s }).template.id));
    expect(ids.size).toBeGreaterThan(1);
  });
});
