import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FAQ } from "@/lib/faq";
import { FAQ_CATEGORIES } from "@/lib/faqFilter";
import { GLOSSARY, GUIDES, HELP_SECTIONS, START_CARDS, searchHelp } from "@/lib/helpContent";
// Note: the "every section id in the index" check reads HelpCenter.tsx, so it runs from the repo root (vitest cwd).

// A link is valid when a page (or route handler) file exists for its path under src/app.
function routeExists(href: string): boolean {
  const clean = href.split(/[?#]/)[0];
  const segments = clean.split("/").filter(Boolean);
  const dir = path.join(process.cwd(), "src", "app", ...segments);
  return fs.existsSync(path.join(dir, "page.tsx")) || fs.existsSync(path.join(dir, "route.ts"));
}

// Reads a component file as text. The node test environment has no DOM, so UI copy is checked in the source.
function readSource(...parts: string[]): string {
  return fs.readFileSync(path.join(process.cwd(), ...parts), "utf8");
}

const HELP_CENTER = readSource("src", "components", "help", "HelpCenter.tsx");
const HELP_FAQ = readSource("src", "components", "help", "HelpFaq.tsx");

describe("help center sections", () => {
  it("has the ten sections in order, each with a title and an id", () => {
    expect(HELP_SECTIONS.map((s) => s.title)).toEqual([
      "Start here",
      "How-to guides",
      "Common questions",
      "Understanding your progress",
      "Demo visitors",
      "Accounts",
      "Troubleshooting",
      "Glossary",
      "Keyboard and accessibility",
      "Still stuck?",
    ]);
    for (const s of HELP_SECTIONS) {
      expect(s.title.trim().length).toBeGreaterThan(0);
      expect(s.id.trim().length).toBeGreaterThan(0);
    }
    expect(new Set(HELP_SECTIONS.map((s) => s.id)).size).toBe(HELP_SECTIONS.length);
  });

  it("has a Common questions section of its own", () => {
    const questions = HELP_SECTIONS.find((s) => s.id === "questions");
    expect(questions?.title).toBe("Common questions");
  });

  it("every section in the index is rendered as a section on the page", () => {
    for (const s of HELP_SECTIONS) {
      expect(HELP_CENTER.includes(`section("${s.id}")`), s.id).toBe(true);
    }
  });
});

describe("help center search label and feedback", () => {
  it("the search field is labelled Search guides and questions", () => {
    expect(HELP_CENTER).toContain(">Search guides and questions<");
    expect(HELP_CENTER).not.toContain("Search the guides and questions");
  });

  it("the Was this helpful vote control is gone", () => {
    expect(HELP_FAQ).not.toContain("Was this helpful");
    expect(HELP_FAQ).not.toContain("votes");
    expect(HELP_FAQ).not.toContain("not saved");
  });
});

describe("help center guides", () => {
  it("every guide has a title, a known topic and numbered steps", () => {
    expect(GUIDES.length).toBeGreaterThanOrEqual(6);
    const topics = new Set<string>(FAQ_CATEGORIES);
    for (const g of GUIDES) {
      expect(g.title.trim().length).toBeGreaterThan(0);
      expect(topics.has(g.category)).toBe(true);
      expect(g.steps.length).toBeGreaterThan(0);
      for (const step of g.steps) expect(step.trim().length).toBeGreaterThan(0);
    }
  });

  it("guide ids are unique", () => {
    expect(new Set(GUIDES.map((g) => g.id)).size).toBe(GUIDES.length);
  });
});

describe("help center glossary", () => {
  it("every term is unique and has a meaning", () => {
    const terms = GLOSSARY.map((g) => g.term.toLowerCase());
    expect(new Set(terms).size).toBe(terms.length);
    for (const g of GLOSSARY) expect(g.meaning.trim().length).toBeGreaterThan(0);
  });

  it("is sorted A to Z, ignoring capitals", () => {
    const terms = GLOSSARY.map((g) => g.term);
    const sorted = [...terms].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
    expect(terms).toEqual(sorted);
  });

  it("contains the terms added for the help center", () => {
    const terms = GLOSSARY.map((g) => g.term);
    for (const t of ["Locked", "Foundations", "Section", "Demo", "Sync status", "Remediation"]) {
      expect(terms, t).toContain(t);
    }
  });
});

describe("help center search", () => {
  it("returns every guide and FAQ item for an empty query", () => {
    const all = searchHelp("");
    expect(all.guides).toHaveLength(GUIDES.length);
    expect(all.faq).toHaveLength(FAQ.length);
  });

  it("returns guides and FAQ items that match the same query", () => {
    const demo = searchHelp("demo");
    expect(demo.guides.map((g) => g.id)).toContain("settings");
    expect(demo.faq.map((i) => i.id)).toContain("demo-length");
  });

  it("applies the category to guides and FAQ items", () => {
    const report = searchHelp("", "Report");
    expect(report.guides.map((g) => g.id)).toEqual(["report"]);
    expect(report.faq.every((i) => i.category === "Report")).toBe(true);
  });

  it("returns nothing for a query that matches no text", () => {
    const none = searchHelp("zzz-no-such-text");
    expect(none.guides).toEqual([]);
    expect(none.faq).toEqual([]);
  });
});

describe("help center links", () => {
  it("every link points to a route that exists under src/app", () => {
    for (const card of START_CARDS) {
      expect(routeExists(card.href), card.href).toBe(true);
    }
  });

  it("the route check rejects a path with no page", () => {
    expect(routeExists("/no-such-route-for-help")).toBe(false);
  });
});
