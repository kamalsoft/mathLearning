// BUG-023: a Locked: refusal says what was and was not saved, and does not claim the session was kept.
import { describe, expect, it } from "vitest";
import { refusalNotice } from "@/components/StudioProvider";

describe("refused save notice", () => {
  it("names the refused reason and says the other changes stay on screen", () => {
    const text = refusalNotice("Locked: Complete the Foundations check to open Stage 1");
    expect(text).toContain("Complete the Foundations check to open Stage 1");
    expect(text).toContain("Your other changes are still on screen and on this device");
    expect(text).not.toContain("Locked:");
  });

  it("does not say the saved progress was kept", () => {
    expect(refusalNotice("Locked: Complete Stage 1 to open Stage 2")).not.toMatch(/progress was kept/i);
  });
});
