import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, userDataDir } from "@/lib/apiPaths";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as signin } from "@/app/api/auth/signin/route";
import { GET as me } from "@/app/api/auth/me/route";
import { PATCH as patchUser } from "@/app/api/admin/users/[id]/route";
import { GET as listUsers } from "@/app/api/admin/users/route";
import { loadUsers } from "@/lib/auth/userStore";
import { approvePending, PROFILE, PASSWORD, reqJson, cookieOf, params } from "./support/accounts";



vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "approval-test-"));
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

const ANA = "ana@example.com";
const signIn = (email: string, password = PASSWORD) => signin(reqJson("/api/auth/signin", "POST", { email, password }));

describe("sign-up approval", () => {
  it("the first account is admin and approved; later accounts are pending with no session cookie", async () => {
    const first = await signup(reqJson("/api/auth/signup", "POST", { name: "A", email: "a@example.com", password: PASSWORD, profile: PROFILE }));
    expect(first.status).toBe(201);
    expect(first.headers.get("set-cookie")).toContain("mma_session=");
    const second = await signup(reqJson("/api/auth/signup", "POST", { name: "B", email: ANA, password: PASSWORD, profile: PROFILE }));
    expect(second.status).toBe(201);
    expect(second.headers.get("set-cookie")).toBeNull();
    expect(await second.json()).toMatchObject({ pending: true, user: { status: "pending" } });
    expect(loadUsers().map((u) => u.status)).toEqual(["approved", "pending"]);
  });

  it("a pending account gets 403 with the waiting message, even with the right password", async () => {
    await signup(reqJson("/api/auth/signup", "POST", { name: "A", email: "a@example.com", password: PASSWORD, profile: PROFILE }));
    await signup(reqJson("/api/auth/signup", "POST", { name: "B", email: ANA, password: PASSWORD, profile: PROFILE }));
    const res = await signIn(ANA);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Your account is waiting for admin approval." });
  });

  it("an approved account signs in with 200 and gets lastSignInAt stamped", async () => {
    await signup(reqJson("/api/auth/signup", "POST", { name: "A", email: "a@example.com", password: PASSWORD, profile: PROFILE }));
    const pending = await signup(reqJson("/api/auth/signup", "POST", { name: "B", email: ANA, password: PASSWORD, profile: PROFILE }));
    const id = (await pending.json()).user.id as string;
    expect(loadUsers().find((u) => u.id === id)?.lastSignInAt).toBeNull();
    const adminCookie = await signIn("a@example.com").then((r) => cookieOf(r));
    const res = await patchUser(reqJson(`/api/admin/users/${id}`, "PATCH", { status: "approved" }, adminCookie), params({ id }));
    expect(res.status).toBe(200);
    const ok = await signIn(ANA);
    expect(ok.status).toBe(200);
    expect((await ok.json()).user.lastSignInAt).toEqual(expect.any(String));
  });

  it("a rejected account gets 403 with the not-approved message and an existing session stops working", async () => {
    await signup(reqJson("/api/auth/signup", "POST", { name: "A", email: "a@example.com", password: PASSWORD, profile: PROFILE }));
    const adminCookie = cookieOf(await signIn("a@example.com"));
    const learnerRes = await signup(reqJson("/api/auth/signup", "POST", { name: "B", email: ANA, password: PASSWORD, profile: PROFILE }));
    const learnerCookie = await approvePending(learnerRes, ANA, PASSWORD);
    expect((await me(reqJson("/api/auth/me", "GET", undefined, learnerCookie))).status).toBe(200);
    const id = (await learnerRes.json()).user.id as string;
    expect((await patchUser(reqJson(`/api/admin/users/${id}`, "PATCH", { status: "rejected" }, adminCookie), params({ id }))).status).toBe(200);
    expect((await me(reqJson("/api/auth/me", "GET", undefined, learnerCookie))).status).toBe(401);
    const res = await signIn(ANA);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "This account was not approved. Contact the administrator." });
  });

  it("an admin cannot reject or demote themself", async () => {
    await signup(reqJson("/api/auth/signup", "POST", { name: "A", email: "a@example.com", password: PASSWORD, profile: PROFILE }));
    const adminCookie = cookieOf(await signIn("a@example.com"));
    const id = loadUsers()[0].id;
    const reject = await patchUser(reqJson(`/api/admin/users/${id}`, "PATCH", { status: "rejected" }, adminCookie), params({ id }));
    expect(reject.status).toBe(422);
    expect((await reject.json()).fields).toHaveProperty("status");
    const demote = await patchUser(reqJson(`/api/admin/users/${id}`, "PATCH", { role: "learner" }, adminCookie), params({ id }));
    expect(demote.status).toBe(422);
    expect((await demote.json()).fields).toHaveProperty("role");
  });

  it("group names are limited to 40 characters and can be cleared with null", async () => {
    await signup(reqJson("/api/auth/signup", "POST", { name: "A", email: "a@example.com", password: PASSWORD, profile: PROFILE }));
    const adminCookie = cookieOf(await signIn("a@example.com"));
    const id = loadUsers()[0].id;
    const long = await patchUser(reqJson(`/api/admin/users/${id}`, "PATCH", { group: "x".repeat(41) }, adminCookie), params({ id }));
    expect(long.status).toBe(422);
    const set = await patchUser(reqJson(`/api/admin/users/${id}`, "PATCH", { group: "Cohort A" }, adminCookie), params({ id }));
    expect((await set.json()).user.group).toBe("Cohort A");
    const cleared = await patchUser(reqJson(`/api/admin/users/${id}`, "PATCH", { group: null }, adminCookie), params({ id }));
    expect((await cleared.json()).user.group).toBeNull();
  });

  it("the user list shows pending accounts so the admin can approve them", async () => {
    await signup(reqJson("/api/auth/signup", "POST", { name: "A", email: "a@example.com", password: PASSWORD, profile: PROFILE }));
    await signup(reqJson("/api/auth/signup", "POST", { name: "B", email: ANA, password: PASSWORD, profile: PROFILE }));
    const adminCookie = cookieOf(await signIn("a@example.com"));
    const body = await (await listUsers(reqJson("/api/admin/users", "GET", undefined, adminCookie))).json();
    expect(body.users.map((u: { status: string }) => u.status)).toEqual(["approved", "pending"]);
  });
});
