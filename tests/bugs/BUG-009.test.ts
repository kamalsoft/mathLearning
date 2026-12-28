// BUG-009: POST /api/assignments calls buildAssignment directly, not the template bank, so
// generated assignments never get a templateId, tier or periodKey. The six-month uniqueness and the
// age/study tier selection (selectAssignment) are therefore not applied to what learners receive.
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSection } from "../../src/lib/auth/guard";
import { userDataDir } from "../../src/lib/apiPaths";
import { POST } from "../../src/app/api/assignments/route";

vi.mock("@/lib/auth/guard", () => ({ requireAdmin: vi.fn(), requireSection: vi.fn(), requireSubmitting: vi.fn() }));

describe("BUG-009 generated assignments use the template bank", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("records the template, tier and rotation period on a generated assignment", async () => {
    const learner = randomUUID();
    vi.mocked(requireSection).mockResolvedValue({ user: { id: learner, role: "learner", isDemo: false } as never, userDir: userDataDir(learner) });
    const res = await POST(new Request("http://test/api/assignments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "generate", count: 5, seed: 42 }),
    }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.templateId).toEqual(expect.any(String));
    expect(["easy", "medium", "hard"]).toContain(body.tier);
    expect(body.periodKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
