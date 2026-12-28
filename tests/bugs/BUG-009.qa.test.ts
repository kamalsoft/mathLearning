// QA edge case for BUG-009: a generated assignment has 10 items, easy to complex, and carries a templateId.
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSection } from "../../src/lib/auth/guard";
import { userDataDir } from "../../src/lib/apiPaths";
import { promptText } from "../../src/lib/prompt";
import { POST } from "../../src/app/api/assignments/route";

vi.mock("@/lib/auth/guard", () => ({ requireAdmin: vi.fn(), requireSection: vi.fn(), requireSubmitting: vi.fn() }));

describe("BUG-009 QA edge", () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it("10 items, easy to complex, with templateId", async () => {
    const learner = randomUUID();
    vi.mocked(requireSection).mockResolvedValue({ user: { id: learner, role: "learner", isDemo: false } as never, userDir: userDataDir(learner) });
    const res = await POST(new Request("http://t/api/assignments", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "generate", count: 10, seed: 42 }) }));
    const body = await res.json();
    expect(body.templateId).toEqual(expect.any(String));
    expect(body.items).toHaveLength(10);
    const digits = body.items.map((i: { prompt: string }) => (i.prompt.match(/\d/g) ?? []).length);
    expect(digits).toEqual([...digits].sort((a: number, b: number) => a - b));
  });
});
