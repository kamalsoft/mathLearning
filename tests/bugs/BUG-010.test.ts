// BUG-010: buildAssignment() cycles skills and keeps random complexity, so items are not ordered easy -> complex.
import { describe, expect, it } from "vitest";
import { buildAssignment } from "../../src/lib/assignments";
import { promptText } from "../../src/lib/prompt";
import { initialState } from "../../src/lib/state";
import { SKILL_ORDER } from "../../src/lib/skills";

describe("BUG-010 generated assignment ordering", () => {
  it("lists items from the fewest prompt digits to the most", () => {
    const now = new Date("2026-12-28T10:00:00.000Z");
    const state = { ...initialState(now), unlocked: [...SKILL_ORDER] };
    const a = buildAssignment({ state, count: 30, seed: 5, now });
    const digits = a.items.map((i) => (promptText(i.spec).match(/\d/g) ?? []).length);
    expect(digits).toEqual([...digits].sort((x, y) => x - y));
  });
});
