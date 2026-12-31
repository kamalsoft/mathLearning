import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import SubmitButton from "@/components/ui/SubmitButton";

const html = (props: Parameters<typeof SubmitButton>[0]) => renderToStaticMarkup(createElement(SubmitButton, props));

describe("SubmitButton", () => {
  it("shows the idle label and is enabled when not busy", () => {
    const out = html({ busy: false, label: "Sign in", busyLabel: "Signing in…" });
    expect(out).toContain(">Sign in<");
    expect(out).not.toContain("disabled");
    expect(out).not.toContain("aria-busy");
  });

  it("swaps to the busy label, marks itself busy and disables while busy", () => {
    const out = html({ busy: true, label: "Sign in", busyLabel: "Signing in…" });
    expect(out).toContain(">Signing in…<");
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain("disabled");
    expect(out).toContain('data-busy="true"');
  });

  it("stays disabled when the form says so, even when not busy", () => {
    expect(html({ busy: false, disabled: true, label: "Assign", busyLabel: "Assigning…" })).toContain("disabled");
  });
});
