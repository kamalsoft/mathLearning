import { describe, expect, it } from "vitest";
import { buildWorksheet } from "@/lib/worksheet";
import { expectedAnswer } from "@/lib/grading";
import { createStudioKernel } from "@/core/studio";
import { SKILL_ORDER } from "@/lib/skills";

describe("buildWorksheet", () => {
  it("respects the requested count", () => {
    const ws = buildWorksheet({ skills: ["x2", "ut_2x2"], count: 12, seed: 5 });
    expect(ws.items).toHaveLength(12);
    expect(ws.items.map((i) => i.n)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
  });

  it("is deterministic for a seed", () => {
    const a = buildWorksheet({ skills: SKILL_ORDER, count: 20, seed: 42, kernel: createStudioKernel() });
    const b = buildWorksheet({ skills: SKILL_ORDER, count: 20, seed: 42, kernel: createStudioKernel() });
    expect(a).toEqual(b);
  });

  it("every answer equals expectedAnswer of its spec", () => {
    const ws = buildWorksheet({ skills: SKILL_ORDER, count: 60, seed: 9 });
    for (const item of ws.items) expect(item.answer).toBe(expectedAnswer(item.spec));
  });

  it("rejects counts outside 1–60", () => {
    expect(() => buildWorksheet({ skills: ["x2"], count: 0, seed: 1 })).toThrow(RangeError);
    expect(() => buildWorksheet({ skills: ["x2"], count: 61, seed: 1 })).toThrow(RangeError);
    expect(() => buildWorksheet({ skills: ["x2"], count: 2.5, seed: 1 })).toThrow(RangeError);
  });
});
