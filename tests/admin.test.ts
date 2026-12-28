import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/apiPaths";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as signin } from "@/app/api/auth/signin/route";
import { GET as me } from "@/app/api/auth/me/route";
import { GET as listUsers } from "@/app/api/admin/users/route";
import { PATCH as patchUser } from "@/app/api/admin/users/[id]/route";
import { GET as userReport } from "@/app/api/admin/users/[id]/report/route";
import { GET as getPath, PUT as putPath } from "@/app/api/admin/path/route";
import { GET as adminMessages, POST as postMessage } from "@/app/api/admin/messages/route";
import { updateUserByAdmin } from "@/lib/auth/userStore";
import { buildAdminReport, userSummary } from "@/lib/adminReport";
import { initialState } from "@/lib/state";
import { emptyProgress } from "@/lib/skills";
import { approvePending } from "./support/accounts";
import { PROFILE, PASSWORD, reqJson, cookieOf, params } from "./support/accounts";

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "admin-test-"));
  return {
    ...actual,
    DATA_DIR: dir,
    UPLOADS_DIR: p.join(dir, "uploads"),
    USERS_FILE: p.join(dir, "users.json"),
    SESSIONS_FILE: p.join(dir, "sessions.json"),
    STATE_FILE: p.join(dir, "user-state.json"),
    ATTEMPTS_FILE: p.join(dir, "quiz-attempts.json"),
    SESSION_LOG_FILE: p.join(dir, "session-logs.json"),
    ASSIGNMENTS_FILE: p.join(dir, "assignments.json"),
    RULES_FILE: p.join(dir, "rules.json"),
    PATH_FILE: p.join(dir, "path.json"),
    MESSAGES_FILE: p.join(dir, "messages.json"),
    userDataDir: (id: string) => p.join(dir, "users", id),
  };
});

beforeEach(() => {
  for (const f of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, f), { recursive: true, force: true });
});

// First sign-up is the admin; a learner signs up, is approved and signs in.
async function setup() {
  const adminRes = await signup(reqJson("/api/auth/signup", "POST", { name: "Admin", email: "admin@example.com", password: PASSWORD, profile: PROFILE }));
  const admin = cookieOf(adminRes);
  const learnerRes = await signup(reqJson("/api/auth/signup", "POST", { name: "Ana", email: "ana@example.com", password: PASSWORD, profile: PROFILE }));
  const learner = await approvePending(learnerRes, "ana@example.com", PASSWORD);
  const learnerId = (await learnerRes.json()).user.id as string;
  return { admin, learner, learnerId };
}

describe("admin routes refuse learners with 403", () => {
  it("every admin endpoint returns 403 to a signed-in learner and 401 without a session", async () => {
    const { learner, learnerId } = await setup();
    const id = { params: Promise.resolve({ id: learnerId }) };
    const calls = [
      await listUsers(reqJson("/api/admin/users", "GET", undefined, learner)),
      await patchUser(reqJson(`/api/admin/users/${learnerId}`, "PATCH", { group: "x" }, learner), id),
      await userReport(reqJson(`/api/admin/users/${learnerId}/report`, "GET", undefined, learner), id),
      await getPath(reqJson("/api/admin/path", "GET", undefined, learner)),
      await putPath(reqJson("/api/admin/path", "PUT", {}, learner)),
      await adminMessages(reqJson("/api/admin/messages", "GET", undefined, learner)),
      await postMessage(reqJson("/api/admin/messages", "POST", {}, learner)),
    ];
    expect(calls.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403, 403]);
    expect((await listUsers(reqJson("/api/admin/users", "GET")))).toHaveProperty("status", 401);
  });
});

describe("admin user list and per-user report", () => {
  it("lists users without password hashes, with status, role, group and a summary", async () => {
    const { admin } = await setup();
    const res = await listUsers(reqJson("/api/admin/users", "GET", undefined, admin));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.users).toHaveLength(2);
    expect(JSON.stringify(body)).not.toContain("passwordHash");
    expect(body.users[1]).toMatchObject({ email: "ana@example.com", role: "learner", status: "approved", group: null, summary: { skillsMastered: 0, drills: 0, quizAttempts: 0 } });
  });

  it("returns a per-learner report with progress and composite index, and 404 for an unknown user", async () => {
    const { admin, learnerId } = await setup();
    const res = await userReport(reqJson(`/api/admin/users/${learnerId}/report`, "GET", undefined, admin), params({ id: learnerId }));
    expect(res.status).toBe(200);
    const report = await res.json();
    expect(report.user).toMatchObject({ email: "ana@example.com", status: "approved" });
    expect(report.progress).toBeNull();
    expect(report.composite).toBeNull();
    const missing = await userReport(reqJson("/api/admin/users/x/report", "GET", undefined, admin), params({ id: "00000000-0000-4000-8000-000000000999" }));
    expect(missing.status).toBe(404);
  });
});

describe("adminReport pure assembly", () => {
  const now = new Date("2026-12-28T10:00:00.000Z");
  const user = { id: "u1", name: "Ana", email: "a@x.io", role: "learner" as const, group: "g1", status: "approved" as const, createdAt: now.toISOString(), lastSignInAt: null, theme: "system" as const, profile: PROFILE as never };

  it("summarises mastered skills and drill counts", () => {
    const state = initialState(now);
    state.unlocked = ["x2", "x11"];
    state.skills = {
      x2: { ...emptyProgress(), attempts: 20, correct: 20, last20: Array(20).fill(true) },
      x11: { ...emptyProgress(), attempts: 5, correct: 2, last20: [true, false, true, false, false] },
    };
    expect(userSummary(state, 3)).toEqual({ skillsMastered: 1, drills: 25, quizAttempts: 3 });
    expect(userSummary(null, 0)).toEqual({ skillsMastered: 0, drills: 0, quizAttempts: 0 });
  });

  it("builds progress rows, composite index, attempts and assignments without upload file names", () => {
    const state = initialState(now);
    state.skills = { x2: { ...emptyProgress(), attempts: 20, correct: 18, last20: Array(20).fill(true) } };
    const report = buildAdminReport({
      user, state, attempts: [], now,
      assignments: { schemaVersion: 1, assignments: [{
        assignment: { id: "a1", title: "T", level: 1, skills: ["x2"], seed: 1, createdAt: now.toISOString(), items: [{ n: 1, skill: "x2", prompt: "p", answer: "42", spec: {} as never }] } as never,
        submissions: [{ id: "s1", submittedAt: now.toISOString(), answers: [], perItem: [{ n: 1, skill: "x2", expected: "42", submitted: "42", correct: true }], score: 1, total: 1, percent: 100, status: "submitted", upload: { file: "secret.pdf", mime: "application/pdf", bytes: 1, originalName: "a.pdf" }, teacher: { reviewedAt: null, overall: "", items: {} } } as never],
      }] },
    });
    expect(report.progress?.skills[0]).toMatchObject({ skill: "x2", attempts: 20, accuracy: 0.9, mastered: true, unlocked: true });
    expect(report.composite?.score).toBeGreaterThan(0);
    expect(report.assignments[0].submissions[0].upload).toMatchObject({ originalName: "a.pdf", hasUpload: true });
    expect(JSON.stringify(report)).not.toContain("secret.pdf");
    expect(report.user).not.toHaveProperty("passwordHash");
  });
});

describe("admin guards and path/messages admin routes", () => {
  it("PATCH cannot leave zero approved admins (guard fires for a non-admin actor)", async () => {
    const { admin } = await setup();
    const adminId = (await listUsers(reqJson("/api/admin/users", "GET", undefined, admin)).then((r) => r.json())).users[0].id;
    await expect(updateUserByAdmin("someone-else", adminId, { role: "learner" })).rejects.toMatchObject({ status: 422 });
  });

  it("admin can read and replace the learning path, and a bad path is rejected with field errors", async () => {
    const { admin } = await setup();
    const current = await getPath(reqJson("/api/admin/path", "GET", undefined, admin));
    expect((await current.json()).schemaVersion).toBe(1);
    const bad = await putPath(reqJson("/api/admin/path", "PUT", { schemaVersion: 1, stages: {} }, admin));
    expect(bad.status).toBe(422);
    expect(Object.keys((await bad.json()).fields)).toContain("stages.1");
  });

  it("admin can post and list messages", async () => {
    const { admin } = await setup();
    const created = await postMessage(reqJson("/api/admin/messages", "POST", { title: "Hi", body: "Welcome", audience: "all" }, admin));
    expect(created.status).toBe(201);
    const listed = await (await adminMessages(reqJson("/api/admin/messages", "GET", undefined, admin))).json();
    expect(listed.messages).toHaveLength(1);
  });
});
