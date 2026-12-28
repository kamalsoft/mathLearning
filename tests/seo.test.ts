import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import Logo from "@/components/brand/Logo";
import { WEBSITE_JSON_LD } from "@/lib/seo";

describe("robots", () => {
  it("disallows /api/ and /admin", () => {
    const rules = robots().rules;
    const list = Array.isArray(rules) ? rules : [rules];
    const disallow = list.flatMap((r) => (Array.isArray(r.disallow) ? r.disallow : [r.disallow]));
    expect(disallow).toContain("/api/");
    expect(disallow).toContain("/admin");
  });
});

describe("sitemap", () => {
  it("lists / and /help", () => {
    const paths = sitemap().map((e) => new URL(e.url).pathname);
    expect(paths).toContain("/");
    expect(paths).toContain("/help");
  });
});

describe("Logo", () => {
  it("renders an svg with an accessible name", () => {
    const html = renderToStaticMarkup(createElement(Logo));
    expect(html).toContain("<svg");
    expect(html).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Mental Math Atelier"/);
  });
});

describe("JSON-LD", () => {
  it("parses to a WebSite object", () => {
    const data = JSON.parse(WEBSITE_JSON_LD);
    expect(data["@type"]).toBe("WebSite");
    expect(data["@context"]).toBe("https://schema.org");
  });
});
