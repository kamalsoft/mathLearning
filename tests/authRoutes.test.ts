import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/apiPaths";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as signin } from "@/app/api/auth/signin/route";
import { POST as signout } from "@/app/api/auth/signout/route";
import { GET as me, PATCH as patchMe } from "@/app/api/auth/me/route";
import { GET as listAssignments, POST as assignments } from "@/app/api/assignments/route";
import { GET as getKey } from "@/app/api/assignments/[id]/key/route";
import { POST as adminAssign } from "@/app/api/admin/assignments/assign/route";
import { approvePending } from "./support/accounts";

// Route tests write to a throwaway directory, never to the real data/ folder.
vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "auth-routes-test-"));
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
    PATH_FILE: p.join(dir, "path.json"),
    MESSAGES_FILE: p.join(dir, "messages.json"),
    userDataDir: (id: string) => p.join(dir, "users", id),
  };
});

const PROFILE = { ageBand: "25-44", studyLevel: "professional", goal: "", dailyMinutes: 15, timezone: "Europe/London", reminders: false };
const PASSWORD = "correct-horse-1";

const json = (url: string, method: string, body: unknown, cookie?: string) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const get = (url: string, cookie?: string) => new Request(`http://localhost${url}`, { headers: cookie ? { cookie } : {} });

// Returns the session cookie pair ("mma_session=…") from a response.
function cookieFrom(res: Response): string {
  const m = /mma_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "");
  if (!m) throw new Error("no session cookie");
  return `mma_session=${m[1]}`;
}

// Signup of a second account is pending, so the helper approves it and signs it in to get a cookie.
async function join(email: string): Promise<{ res: Response; cookie: string }> {
  const res = await signup(json("/api/auth/signup", "POST", { name: "Learner", email, password: PASSWORD, profile: PROFILE }));
  if (res.status !== 201) return { res, cookie: "" };
  return { res, cookie: (await approvePending(res, email, PASSWORD)) || cookieFrom(res) };
}

beforeEach(() => {
  for (const f of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, f), { recursive: true, force: true });
});

describe("signup and cookies", () => {
  it("returns 201 with the user (no hash) and an httpOnly lax session cookie", async () => {
    const { res } = await join("new@example.com");
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.user).toMatchObject({ email: "new@example.com", role: "admin" });
    expect(body.user).not.toHaveProperty("passwordHash");
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=lax/i);
  });

  it("returns 422 with field errors on bad input and 400 on bad JSON", async () => {
    const bad = await signup(json("/api/auth/signup", "POST", { name: "", email: "x", password: "short", profile: PROFILE }));
    expect(bad.status).toBe(422);
    expect(await bad.json()).toMatchObject({ error: expect.any(String), fields: expect.objectContaining({ email: expect.any(String) }) });
    expect((await signup(json("/api/auth/signup", "POST", "{nope"))).status).toBe(400);
  });

  it("returns 409 with the generic message for a duplicate email", async () => {
    await join("dupe@example.com");
    const again = await join("dupe@example.com");
    expect(again.res.status).toBe(409);
    expect(await again.res.json()).toEqual({ error: "Could not create account with these details" });
  });
});

describe("signin", () => {
  it("signs in with the right password and sets the cookie", async () => {
    await join("in@example.com");
    const res = await signin(json("/api/auth/signin", "POST", { email: "IN@example.com", password: PASSWORD }));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("mma_session=");
  });

  it("answers a wrong password and an unknown email with the same 401 message", async () => {
    await join("same@example.com");
    const wrong = await signin(json("/api/auth/signin", "POST", { email: "same@example.com", password: "wrong-password-2" }));
    const unknown = await signin(json("/api/auth/signin", "POST", { email: "nobody@example.com", password: "wrong-password-2" }));
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual({ error: "Email or password is incorrect." });
    expect(await unknown.json()).toEqual({ error: "Email or password is incorrect." });
  });

  it("returns 429 on the 6th attempt even with the right password", async () => {
    await join("limit@example.com");
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      statuses.push((await signin(json("/api/auth/signin", "POST", { email: "limit@example.com", password: "wrong-password-2" }))).status);
    }
    const sixth = await signin(json("/api/auth/signin", "POST", { email: "limit@example.com", password: PASSWORD }));
    expect(statuses).toEqual([401, 401, 401, 401, 401]);
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toEqual({ error: "Too many attempts. Try again later." });
  });
});

describe("me, signout and profile", () => {
  it("GET /me is 401 without a cookie and 200 with one", async () => {
    expect((await me(get("/api/auth/me"))).status).toBe(401);
    const { cookie } = await join("me@example.com");
    const res = await me(get("/api/auth/me", cookie));
    expect(res.status).toBe(200);
    expect((await res.json()).user.email).toBe("me@example.com");
  });

  it("PATCH /me updates name and profile but never the role", async () => {
    const { cookie } = await join("patch@example.com");
    const res = await patchMe(json("/api/auth/me", "PATCH", { name: "New Name", role: "admin", profile: { dailyMinutes: 30 } }, cookie));
    expect(res.status).toBe(200);
    const user = (await res.json()).user;
    expect(user).toMatchObject({ name: "New Name", profile: expect.objectContaining({ dailyMinutes: 30 }) });
    expect(user.role).toBe("admin");
    expect((await patchMe(json("/api/auth/me", "PATCH", { profile: { dailyMinutes: 99 } }, cookie))).status).toBe(422);
  });

  it("PATCH /me sets the theme alone or with other fields; a bad value is 422 with a field error", async () => {
    const { cookie } = await join("theme@example.com");
    expect((await (await me(get("/api/auth/me", cookie))).json()).user.theme).toBe("system");
    const dark = await patchMe(json("/api/auth/me", "PATCH", { theme: "dark" }, cookie));
    expect(dark.status).toBe(200);
    expect((await dark.json()).user.theme).toBe("dark");
    const both = await patchMe(json("/api/auth/me", "PATCH", { theme: "light", name: "Theme Name" }, cookie));
    expect(both.status).toBe(200);
    expect((await both.json()).user).toMatchObject({ theme: "light", name: "Theme Name" });
    const bad = await patchMe(json("/api/auth/me", "PATCH", { theme: "sepia" }, cookie));
    expect(bad.status).toBe(422);
    expect((await bad.json()).fields.theme).toBeTruthy();
    expect((await (await me(get("/api/auth/me", cookie))).json()).user.theme).toBe("light");
  });

  it("signout destroys the session", async () => {
    const { cookie } = await join("out@example.com");
    await signout(json("/api/auth/signout", "POST", {}, cookie));
    expect((await me(get("/api/auth/me", cookie))).status).toBe(401);
  });
});

describe("assignment answer key", () => {
  it("learner GET /api/assignments has no answer fields", async () => {
    const admin = await join("root@example.com"); // first sign-up becomes admin
    const learner = await join("learner@example.com");
    const learnerId = (await learner.res.json()).user.id as string;
    // Learners receive work; the admin assigns it.
    const created = await adminAssign(json("/api/admin/assignments/assign", "POST", { learnerId }, admin.cookie));
    expect(created.status).toBe(201);
    expect(JSON.stringify(await created.json())).not.toContain('"answer"');
    const body = await (await listAssignments(get("/api/assignments", learner.cookie))).json();
    expect(body.assignments).toHaveLength(1);
    for (const item of body.assignments[0].items) expect(item).not.toHaveProperty("answer");
    expect(JSON.stringify(body)).not.toContain('"expected"');
  });

  it("GET /key returns 403 for a learner and the answers for an admin", async () => {
    const admin = await join("boss@example.com");
    const learner = await join("pupil@example.com");
    const made = await assignments(json("/api/assignments", "POST", { action: "generate", count: 2, seed: 3 }, admin.cookie));
    const { id } = await made.json();

    const denied = await getKey(get(`/api/assignments/${id}/key`, learner.cookie), { params: Promise.resolve({ id }) });
    expect(denied.status).toBe(403);

    const ok = await getKey(get(`/api/assignments/${id}/key`, admin.cookie), { params: Promise.resolve({ id }) });
    expect(ok.status).toBe(200);
    const key = await ok.json();
    expect(key.items.every((i: { answer?: string }) => typeof i.answer === "string")).toBe(true);
  });

  it("GET /key returns 401 without a session", async () => {
    const res = await getKey(get("/api/assignments/x/key"), { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000000" }) });
    expect(res.status).toBe(401);
  });
});
