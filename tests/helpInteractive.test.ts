import { describe, expect, it } from "vitest";
import { FAQ } from "@/lib/faq";
import { FAQ_CATEGORIES, filterFaq } from "@/lib/faqFilter";

describe("Help & FAQ interactive filter", () => {
  it("returns every item for an empty query and All", () => {
    expect(filterFaq(FAQ, "", "All")).toHaveLength(FAQ.length);
    expect(filterFaq(FAQ, "   ", "All")).toHaveLength(FAQ.length);
  });

  it("filters by category", () => {
    const demo = filterFaq(FAQ, "", "Demo");
    expect(demo.length).toBeGreaterThan(0);
    expect(demo.every((i) => i.category === "Demo")).toBe(true);
    expect(demo.map((i) => i.id)).toEqual(FAQ.filter((i) => i.category === "Demo").map((i) => i.id));
  });

  it("matches the question and the answer text", () => {
    expect(filterFaq(FAQ, "24 hours", "All").map((i) => i.id)).toEqual(["demo-length"]);
    expect(filterFaq(FAQ, "Appearance", "All").map((i) => i.id)).toEqual(["theme"]);
  });

  it("combines search with category", () => {
    expect(filterFaq(FAQ, "demo", "Account")).toEqual([]);
    expect(filterFaq(FAQ, "demo", "Demo").length).toBeGreaterThan(0);
  });

  it("returns nothing for a query that matches no text", () => {
    expect(filterFaq(FAQ, "zzz-no-such-text", "All")).toEqual([]);
  });

  it("search is case-insensitive", () => {
    const lower = filterFaq(FAQ, "sign in", "All").map((i) => i.id);
    expect(lower.length).toBeGreaterThan(0);
    expect(filterFaq(FAQ, "SIGN IN", "All").map((i) => i.id)).toEqual(lower);
    expect(filterFaq(FAQ, "SiGn In", "All").map((i) => i.id)).toEqual(lower);
  });

  it("every item has a category from the allowed list", () => {
    const allowed = new Set<string>(FAQ_CATEGORIES);
    for (const item of FAQ) expect(allowed.has(item.category)).toBe(true);
  });

  it("every item id is unique and non-empty", () => {
    const ids = FAQ.map((i) => i.id);
    expect(ids.every((id) => id.length > 0)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
