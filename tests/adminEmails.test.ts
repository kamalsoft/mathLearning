// Admin role by configuration: ADMIN_EMAILS, or the first account when it is empty.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { roleFor } from "../src/lib/auth/userStore";

const saved = process.env.ADMIN_EMAILS;
beforeEach(() => { delete process.env.ADMIN_EMAILS; });
afterEach(() => { if (saved === undefined) delete process.env.ADMIN_EMAILS; else process.env.ADMIN_EMAILS = saved; });

describe("roleFor", () => {
  it("gives admin to an email listed in ADMIN_EMAILS, ignoring case and spaces", () => {
    process.env.ADMIN_EMAILS = "Boss@Example.com, second@example.com";
    expect(roleFor("boss@example.com", true)).toBe("admin");
    expect(roleFor("  SECOND@example.com ", true)).toBe("admin");
  });

  it("gives learner to other emails once ADMIN_EMAILS is set", () => {
    process.env.ADMIN_EMAILS = "boss@example.com";
    expect(roleFor("someone@example.com", false)).toBe("learner");
  });

  it("makes the first account admin only when ADMIN_EMAILS is empty", () => {
    expect(roleFor("first@example.com", false)).toBe("admin");
    expect(roleFor("second@example.com", true)).toBe("learner");
  });
});
