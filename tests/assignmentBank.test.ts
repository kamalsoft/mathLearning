import { describe, expect, it, vi } from "vitest";
import { ASSIGNMENT_BANK, ASSIGNMENT_BANK_ITEMS, BANK_VARIANTS, DIGIT_LIMIT, TIERS, bankFingerprints } from "@/lib/assignmentBank";
import { SKILL_ORDER } from "@/lib/skills";
import { promptText } from "@/lib/prompt";

describe("assignment template bank", () => {
  it("has 20 skills x 3 tiers x 17 variants = 1020 templates", () => {
    expect(SKILL_ORDER).toHaveLength(20);
    expect(ASSIGNMENT_BANK).toHaveLength(SKILL_ORDER.length * TIERS.length * BANK_VARIANTS);
    expect(ASSIGNMENT_BANK).toHaveLength(1020);
    expect(new Set(ASSIGNMENT_BANK.map((t) => t.id)).size).toBe(1020);
  });

  it("gives every template a unique fingerprint", () => {
    const fps = bankFingerprints();
    expect(fps).toHaveLength(1020);
    expect(new Set(fps).size).toBe(1020);
  });

  it("gives every assignment 10 items", () => {
    expect(ASSIGNMENT_BANK_ITEMS).toBe(10);
    for (const t of ASSIGNMENT_BANK) expect(t.items).toHaveLength(10);
  });

  it("orders items easy → complex with numbers 1..10", () => {
    for (const t of ASSIGNMENT_BANK) {
      t.items.forEach((item, i) => {
        expect(item.n).toBe(i + 1);
        if (i > 0) expect(item.complexity).toBeGreaterThanOrEqual(t.items[i - 1].complexity);
      });
    }
  });

  it("keeps every item within its tier's digit limit, and counts digits from the real prompt", () => {
    for (const t of ASSIGNMENT_BANK) {
      for (const item of t.items) {
        expect(item.complexity).toBeLessThanOrEqual(DIGIT_LIMIT[t.tier]);
        expect(item.prompt).toBe(promptText(item.spec));
        expect(item.complexity).toBe((item.prompt.match(/\d/g) ?? []).length);
      }
    }
  });

  it("covers every skill in every tier", () => {
    for (const skill of SKILL_ORDER) {
      for (const tier of TIERS) {
        expect(ASSIGNMENT_BANK.some((t) => t.skill === skill && t.tier === tier)).toBe(true);
      }
    }
  });

  it("is deterministic: a fresh module load builds identical items", async () => {
    const first = ASSIGNMENT_BANK.map((t) => t.items.map((i) => i.prompt).join("|"));
    vi.resetModules();
    const fresh = await import("@/lib/assignmentBank");
    expect(fresh.ASSIGNMENT_BANK.map((t) => t.items.map((i) => i.prompt).join("|"))).toEqual(first);
  });
});
