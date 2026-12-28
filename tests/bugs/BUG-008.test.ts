// BUG-008: the admin answer-key route (and the review route) search the ADMIN's own assignments folder,
// so a learner's assignment is never found and every key/review request returns 404.
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireAdmin } from "../../src/lib/auth/guard";
import { createAssignment } from "../../src/lib/assignmentStore";
import { buildAssignment } from "../../src/lib/assignments";
import { userDataDir } from "../../src/lib/apiPaths";
import { initialState } from "../../src/lib/state";
import { GET } from "../../src/app/api/assignments/[id]/key/route";

vi.mock("@/lib/auth/guard", () => ({ requireAdmin: vi.fn(), requireSection: vi.fn(), requireSubmitting: vi.fn() }));

describe("BUG-008 admin answer key for a learner's assignment", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("returns the learner's answer key to an admin", async () => {
    const now = new Date("2026-12-28T10:00:00.000Z");
    const admin = randomUUID();
    const learner = randomUUID();
    const assignment = buildAssignment({ state: initialState(now), count: 3, seed: 7, now });
    await createAssignment(userDataDir(learner), assignment);

    vi.mocked(requireAdmin).mockResolvedValue({ user: { id: admin, role: "admin" } as never, userDir: userDataDir(admin) });
    const res = await GET(new Request(`http://test/api/assignments/${assignment.id}/key`), { params: Promise.resolve({ id: assignment.id }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(3);
  });
});
