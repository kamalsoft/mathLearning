import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { learnLine, levelSummary, opensAfter, sectionsDoneText, stageStatus } from "@/components/learn/levelStripModel";
import { STAGE_CARDS } from "@/components/auth/LandingPage";
import { StageMap } from "@/components/report/StageMap";

describe("level helpers", () => {
  it("writes the Learn header progress line", () => {
    expect(sectionsDoneText(4, 6)).toBe("4 of 6 modules complete");
    expect(sectionsDoneText(0, 7)).toBe("0 of 7 modules complete");
  });

  it("marks current, unlocked and locked stages", () => {
    expect(stageStatus(2, 1)).toBe("unlocked");
    expect(stageStatus(2, 2)).toBe("current");
    expect(stageStatus(2, 3)).toBe("locked");
    expect(stageStatus(1, 5)).toBe("locked");
  });

  it("builds the Learn one-liner with the next stage", () => {
    expect(learnLine(2, STAGE_CARDS)).toBe("Stage 2 · Verification · Next: Stage 3 opens at the accuracy target");
  });

  it("ends the Learn one-liner on the last stage", () => {
    expect(learnLine(5, STAGE_CARDS)).toBe("Stage 5 · Hybrid shortcuts · Final stage");
  });

  it("builds the Report summary counts", () => {
    expect(levelSummary(2, 5, 0, 2)).toBe("Stage 2 of 5 · 0 of 2 skills mastered");
  });

  it("explains what opens each stage", () => {
    expect(opensAfter(1)).toBe("Starting stage, open from the first lesson.");
    expect(opensAfter(4)).toBe("Opens after Stage 3 reaches its accuracy target.");
  });

  it("Report stage map lists all five stages with one current step", () => {
    const html = renderToStaticMarkup(createElement(StageMap, { level: 2, skills: {} }));
    for (const s of STAGE_CARDS) expect(html).toContain(s.title.replace("&", "&amp;"));
    expect(html.match(/<li /g)).toHaveLength(5);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain("Stage 2 of 5 · 0 of 2 skills mastered");
    expect(html).toContain("Opens after Stage 4 reaches its accuracy target.");
  });
});
