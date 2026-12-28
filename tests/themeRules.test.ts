// Theme rules for learners, signed-out visitors and the landing page. The demo rule is in demoDetails.test.ts.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LandingPage } from "@/components/auth/LandingPage";
import { effectiveTheme } from "@/lib/theme";

const learner = (theme: "light" | "dark" | "system") => ({ isDemo: false, theme });

describe("effectiveTheme for a learner", () => {
  it("dark stays dark whatever the OS and the browser copy say", () => {
    expect(effectiveTheme(learner("dark"), "light", false)).toBe("dark");
    expect(effectiveTheme(learner("dark"), "system", true)).toBe("dark");
  });

  it("light stays light whatever the OS and the browser copy say", () => {
    expect(effectiveTheme(learner("light"), "dark", true)).toBe("light");
  });

  it("system follows the OS setting", () => {
    expect(effectiveTheme(learner("system"), "light", true)).toBe("dark");
    expect(effectiveTheme(learner("system"), "dark", false)).toBe("light");
  });

  it("the account choice wins over a different browser copy", () => {
    expect(effectiveTheme(learner("light"), "dark", false)).toBe("light");
  });
});

describe("effectiveTheme when nobody is signed in", () => {
  it("uses the browser copy", () => {
    expect(effectiveTheme(null, "dark", false)).toBe("dark");
    expect(effectiveTheme(null, "light", true)).toBe("light");
  });

  it("system follows the OS setting", () => {
    expect(effectiveTheme(null, "system", true)).toBe("dark");
    expect(effectiveTheme(null, "system", false)).toBe("light");
  });
});

describe("landing page", () => {
  it("is always light, even when the browser copy says dark", () => {
    // The landing wrapper pins data-theme="light" in its own markup, so the stored choice cannot change it.
    const html = renderToStaticMarkup(createElement(LandingPage, { onSignUp: () => {}, onSignIn: () => {}, onLevels: () => {}, onDemo: () => {} }));
    expect(html.startsWith('<div data-theme="light" class="theme-surface">')).toBe(true);
  });
});
