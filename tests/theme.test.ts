import { describe, expect, it } from "vitest";
import { parseTheme, resolveTheme } from "@/lib/theme";

describe("parseTheme", () => {
  it("accepts the three stored values", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("system")).toBe("system");
  });

  it("falls back to light (the default) for missing or unknown values", () => {
    expect(parseTheme(null)).toBe("light");
    expect(parseTheme(undefined)).toBe("light");
    expect(parseTheme("")).toBe("light");
    expect(parseTheme("Dark")).toBe("light");
    expect(parseTheme("sepia")).toBe("light");
    expect(parseTheme(1)).toBe("light");
  });
});

describe("resolveTheme", () => {
  it("returns an explicit choice regardless of the OS setting", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("light", false)).toBe("light");
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("follows the OS setting for system", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});
