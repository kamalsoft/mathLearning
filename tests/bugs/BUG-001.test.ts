// BUG-001: demo visitors must not generate assignments. The route cannot be called without a live session,
// so this reads the POST handler and checks the demo refusal sits before the generation logic.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../src/app/api/assignments/route.ts", import.meta.url), "utf8");
const post = source.slice(source.indexOf("export async function POST"));

describe("BUG-001 demo visitors cannot generate assignments", () => {
  it("refuses demo accounts in POST before reading the body", () => {
    const refusal = post.indexOf("auth.user.isDemo");
    expect(refusal).toBeGreaterThan(-1);
    expect(post.slice(refusal, refusal + 200)).toContain("status: 403");
    expect(refusal).toBeLessThan(post.indexOf("readJsonBody"));
  });
});
