import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { spanClass } from "@/lib/bento";
import { Bento, BentoCard } from "@/components/ui/Bento";
import Collapsible from "@/components/ui/Collapsible";

describe("spanClass", () => {
  it("maps each span to a md column span and the hero card is narrower than wide", () => {
    expect(spanClass("wide")).toBe("md:col-span-6");
    expect(spanClass("hero")).toBe("md:col-span-4");
    expect(spanClass("half")).toBe("md:col-span-3");
    expect(spanClass("third")).toBe("md:col-span-2");
  });
});

describe("Bento and BentoCard", () => {
  it("stacks on phones and uses the glass surface on each card", () => {
    const out = renderToStaticMarkup(createElement(Bento, { children: createElement(BentoCard, { span: "half", children: "x" }) }));
    expect(out).toContain("grid-cols-1");
    expect(out).toContain("md:grid-cols-6");
    expect(out).toContain("surface-glass");
    expect(out).toContain("md:col-span-3");
  });
});

describe("Collapsible", () => {
  it("is closed by default and shows its count", () => {
    const out = renderToStaticMarkup(createElement(Collapsible, { summary: "History", count: 4, children: "body" }));
    expect(out).toContain("<details");
    expect(out).not.toContain(" open");
    expect(out).toContain(">4<");
    expect(out).toContain("History");
  });

  it("opens when defaultOpen is set", () => {
    const out = renderToStaticMarkup(createElement(Collapsible, { summary: "Inbox", defaultOpen: true, children: "body" }));
    expect(out).toContain(" open");
  });
});
