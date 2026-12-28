import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/apiPaths";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as signin } from "@/app/api/auth/signin/route";
import { GET as me } from "@/app/api/auth/me/route";
import { PATCH as patchUser } from "@/app/api/admin/users/[id]/route";
import { POST as signOutEverywhere } from "@/app/api/admin/users/[id]/sessions/route";
import { approvePending, PROFILE, PASSWORD, reqJson, cookieOf, params } from "./support/accounts";

// Route tests write to a throwaway directory, never to the real data/ folder.
vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "admin-sessions-test-"));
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
  const adminId = (await adminRes.clone().json()).user.id as string;
  const learnerRes = await signup(reqJson("/api/auth/signup", "POST", { name: "Ana", email: "ana@example.com", password: PASSWORD, profile: PROFILE }));
  const learnerId = (await learnerRes.clone().json()).user.id as string;
  const learner = await approvePending(learnerRes, "ana@example.com", PASSWORD);
  return { admin, adminId, learner, learnerId };
}

const idParams = (id: string) => params({ id });

describe("admin signs a learner out everywhere", () => {
  it("removes the learner's session so the cookie no longer works", async () => {
    const { admin, learner, learnerId } = await setup();
    expect((await me(reqJson("/api/auth/me", "GET", undefined, learner))).status).toBe(200);

    const res = await signOutEverywhere(reqJson(`/api/admin/users/${learnerId}/sessions`, "POST", undefined, admin), idParams(learnerId));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    expect((await me(reqJson("/api/auth/me", "GET", undefined, learner))).status).toBe(401);
  });

  it("refuses the admin's own id with 422", async () => {
    const { admin, adminId } = await setup();
    const res = await signOutEverywhere(reqJson(`/api/admin/users/${adminId}/sessions`, "POST", undefined, admin), idParams(adminId));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Use Sign out for your own session" });
    expect((await me(reqJson("/api/auth/me", "GET", undefined, admin))).status).toBe(200);
  });

  it("gives a learner 403 and no session to a caller without one 401", async () => {
    const { learner, learnerId } = await setup();
    const asLearner = await signOutEverywhere(reqJson(`/api/admin/users/${learnerId}/sessions`, "POST", undefined, learner), idParams(learnerId));
    expect(asLearner.status).toBe(403);
    const anon = await signOutEverywhere(reqJson(`/api/admin/users/${learnerId}/sessions`, "POST"), idParams(learnerId));
    expect(anon.status).toBe(401);
    expect((await me(reqJson("/api/auth/me", "GET", undefined, learner))).status).toBe(200);
  });

  it("returns 404 for a malformed id and for an unknown valid id", async () => {
    const { admin } = await setup();
    const bad = await signOutEverywhere(reqJson("/api/admin/users/not-a-uuid/sessions", "POST", undefined, admin), idParams("not-a-uuid"));
    expect(bad.status).toBe(404);
    const unknown = "00000000-0000-4000-8000-000000000000";
    const missing = await signOutEverywhere(reqJson(`/api/admin/users/${unknown}/sessions`, "POST", undefined, admin), idParams(unknown));
    expect(missing.status).toBe(404);
  });
});

describe("a disabled learner cannot sign in", () => {
  it("refuses sign-in with 403 after the admin disables the account, and allows it again once enabled", async () => {
    const { admin, learnerId } = await setup();
    const disable = await patchUser(reqJson(`/api/admin/users/${learnerId}`, "PATCH", { status: "disabled" }, admin), idParams(learnerId));
    expect(disable.status).toBe(200);

    const refused = await signin(reqJson("/api/auth/signin", "POST", { email: "ana@example.com", password: PASSWORD }));
    expect(refused.status).toBe(403);
    expect(refused.headers.get("set-cookie")).toBeNull();

    const enable = await patchUser(reqJson(`/api/admin/users/${learnerId}`, "PATCH", { status: "approved" }, admin), idParams(learnerId));
    expect(enable.status).toBe(200);
    const ok = await signin(reqJson("/api/auth/signin", "POST", { email: "ana@example.com", password: PASSWORD }));
    expect(ok.status).toBe(200);
  });
});
