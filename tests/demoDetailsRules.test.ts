// The disabled-reason text under the demo button. Pure rules only; no server or database.
import { describe, expect, it } from "vitest";
import { demoDetailsBlocker, type DemoDetailsValues } from "../src/lib/demoDetailsRules";

const ok: DemoDetailsValues = { name: "Asha", email: "asha@example.com", phone: "", willingness: "now", consent: false };

describe("demoDetailsBlocker", () => {
  it("returns null when every required field is valid", () => {
    expect(demoDetailsBlocker(ok)).toBeNull();
    expect(demoDetailsBlocker({ ...ok, phone: "+91 98765 43210", consent: true })).toBeNull();
  });

  it("asks for name and email first when either is missing or bad", () => {
    const text = "Add your name and email to continue";
    expect(demoDetailsBlocker({ ...ok, name: "   " })).toBe(text);
    expect(demoDetailsBlocker({ ...ok, email: "asha" })).toBe(text);
    expect(demoDetailsBlocker({ ...ok, name: "", willingness: null })).toBe(text);
  });

  it("asks for a start time when name and email are fine", () => {
    expect(demoDetailsBlocker({ ...ok, willingness: null })).toBe("Choose when you would like to start to continue");
  });

  it("asks for a valid phone when that is the only problem", () => {
    expect(demoDetailsBlocker({ ...ok, phone: "12" })).toBe("Check your phone number to continue");
  });

  it("treats a name over 80 characters as missing", () => {
    expect(demoDetailsBlocker({ ...ok, name: "a".repeat(81) })).toBe("Add your name and email to continue");
    expect(demoDetailsBlocker({ ...ok, name: "a".repeat(80) })).toBeNull();
  });
});
