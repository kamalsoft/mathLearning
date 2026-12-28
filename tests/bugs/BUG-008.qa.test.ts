// QA edge cases for BUG-008: admin gets 200 on the key route for a learner's assignment; a non-admin is refused by requireAdmin (403).
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireAdmin } from "../../src/lib/auth/guard";
import { createAssignment } from "../../src/lib/assignmentStore";
import { buildAssignment } from "../../src/lib/assignments";
import { userDataDir } from "../../src/lib/apiPaths";
import { initialState } from "../../src/lib/state";
import { GET } from "../../src/app/api/assignments/[id]/key/route";

vi.mock("@/lib/auth/guard", () => ({ requireAdmin: vi.fn(), requireSection: vi.fn(), requireSubmitting: vi.fn() }));

describe("BUG-008 QA edge cases", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("admin gets the learner's key (200) from the learner's folder", async () => {
    const now = new Date("2026-12-28T10:00:00.000Z");
    const admin = randomUUID();
    const learner = randomUUID();
    const a = buildAssignment({ state: initialState(now), count: 2, seed: 3, now });
    await createAssignment(userDataDir(learner), a);
    vi.mocked(requireAdmin).mockResolvedValue({ user: { id: admin, role: "admin" } as never, userDir: userDataDir(admin) });
    const res = await GET(new Request("http://t/x"), { params: Promise.resolve({ id: a.id }) });
    expect(res.status).toBe(200);
    expect((await res.json()).items[0].answer).toEqual(expect.any(String));
  });

  it("learner is refused with 403 by the admin guard and never reaches the key", async () => {
    vi.mocked(requireAdmin).mockResolvedValue(NextResponse.json({ error: "Admins only" }, { status: 403 }));
    const res = await GET(new Request("http://t/x"), { params: Promise.resolve({ id: randomUUID() }) });
    expect(res.status).toBe(403);
  });
});
