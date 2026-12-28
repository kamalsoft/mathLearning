import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LEARN_MODULES, type Block } from "@/content/learn";
import LearnHub from "@/components/learn/LearnHub";
import { moduleStatuses } from "@/lib/learnOrder";
import { SECTION_TITLES, lockedSentence, sectionStatuses, type SectionStatus } from "@/lib/sections";
import { initialState } from "@/lib/state";


describe("learn reading order", () => {
  const assessment = LEARN_MODULES.find((m) => m.id === "assessment")!;

  it("puts the graded check in its own assessment module, at the end of the page", () => {
    expect(LEARN_MODULES.map((m) => m.id).slice(-1)).toEqual(["assessment"]);
    expect(assessment.sections.map((s) => s.id)).toEqual(["foundations-check"]);
    expect(assessment.sections[0].blocks.some((b) => b.type === "foundations-check")).toBe(true);
    expect(assessment.sections[0].title).toBe("Foundations check (10 questions, pass at 8 of 10)");
  });

  it("keeps the graded check out of every lesson module", () => {
    for (const m of LEARN_MODULES.filter((x) => x.id !== "assessment")) {
      for (const s of m.sections) expect(s.blocks.some((b) => b.type === "foundations-check"), `${m.id}/${s.id}`).toBe(false);
    }
  });

  it("ends every section that has a drill with a Try 3 set, and only the remediation router has none", () => {
    const withoutTry3: string[] = [];
    for (const m of LEARN_MODULES) for (const s of m.sections) {
      const last: Block | undefined = s.blocks[s.blocks.length - 1];
      const ok = last?.type === "checkpoint" && last.title.startsWith("Try 3");
      if (!ok) withoutTry3.push(`${m.id}/${s.id}`);
    }
    // The remediation router shows diagrams only, so it has no drill to end on.
    expect(withoutTry3.sort()).toEqual(["assessment/foundations-check", "errors/remediation-router"]);
  });

  it("keeps the prose before the section's questions", () => {
    for (const m of LEARN_MODULES) for (const s of m.sections) {
      const firstProse = s.blocks.findIndex((b) => b.type === "p");
      const firstQuestion = s.blocks.findIndex((b) => b.type === "try" || b.type === "checkpoint");
      if (firstQuestion === -1 || firstProse === -1) continue;
      expect(firstProse, `${m.id}/${s.id}`).toBeLessThan(firstQuestion);
    }
  });
});

describe("locked module still shows its lesson", () => {
  // Foundations not yet passed: Foundations is current, so every Stage 1 module is locked by the section gate.
  const sections: SectionStatus[] = SECTION_TITLES.map((title, k) => ({
    index: k,
    title,
    status: k === 0 ? "current" : "locked",
    statusText: k === 0 ? "Current" : "Locked",
    lockedText: k === 0 ? null : lockedSentence(k),
  }));
  const statuses = moduleStatuses(sections);

  it("renders the lesson prose, the lock line, and no try or checkpoint controls", () => {
    const html = renderToStaticMarkup(createElement(LearnHub as never, { startModuleId: "tier1", statuses }));
    expect(html).toContain("Double each digit and carry the tens");
    expect(html).toContain("Lesson open · Practice locked. Complete the Foundations check (Module 10, at the end of this page) to open Stage 1.");
    expect(html).toContain("Practice locked. Complete the Foundations check (Module 10, at the end of this page) to open Stage 1.");
    expect(html).toContain("Practice · locked");
    expect(html).not.toContain("Start Try 3");
    expect(html).not.toContain("Check</button>");
  });

  it("renders the module and section headings in order: h2 module, h3 section", () => {
    const html = renderToStaticMarkup(createElement(LearnHub as never, { startModuleId: "tier1", statuses }));
    expect(html).toContain("<h2");
    expect(html).toContain("<h3");
    expect(html.indexOf("<h2")).toBeLessThan(html.indexOf("<h3"));
  });
});

describe("learn first screen: course outline", () => {
  const fresh = sectionStatuses(initialState(new Date(0)));
  const statuses = moduleStatuses(fresh);

  it("opens on the current module; locked modules are text with their reason, never buttons", () => {
    const html = renderToStaticMarkup(createElement(LearnHub as never, { statuses }));
    expect(html).toContain("Why the Trachtenberg system works right to left"); // first lesson is visible at once
    expect(html).toContain("Course outline");
    expect(html).toContain("Complete the Foundations check (Module 10, at the end of this page) to open Stage 1");
    expect(html).not.toMatch(/<button[^>]*>(?:(?!<\/button>).)*Tier 1: adding/);
    expect(html).toMatch(/<p[^>]*>(?:(?!<\/p>).)*Tier 1: adding/);
    expect(html).toContain("Learn one step at a time");
    expect(html).toContain("modules complete");
  });

  it("gives the reason for the next locked stage and a Go to Practice button at the end of the open content", () => {
    const html = renderToStaticMarkup(createElement(LearnHub as never, { startModuleId: "assessment", statuses }));
    expect(html).toContain("Complete the Foundations check (Module 10, at the end of this page) to open Stage 1.");
    expect(html).toContain("Go to Practice");
    expect(html).not.toContain("Next stage opens when this one is complete");
  });

  it("shows one 'Module N of 10' heading for the open module, not two", () => {
    const html = renderToStaticMarkup(createElement(LearnHub as never, { startModuleId: "tier1", statuses }));
    expect(html.split("Module 2 of 10").length - 1).toBe(1);
  });

  it("shows a short message, not a crash, when no lessons are open for the account", () => {
    const html = renderToStaticMarkup(createElement(LearnHub as never, { modules: [], statuses: [] }));
    expect(html).toContain("No lessons are open for this account yet.");
  });
});
