import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, userDataDir, STATE_FILE } from "@/lib/apiPaths";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as signin } from "@/app/api/auth/signin/route";
import { POST as demo } from "@/app/api/auth/demo/route";
import { PATCH as patchUser } from "@/app/api/admin/users/[id]/route";
import { readJson } from "@/lib/atomicJson";
import { demoSeedAttempts, demoSeedState } from "@/lib/demo";
import { validateLearnerState } from "@/lib/validateState";
import { loadUsers } from "@/lib/auth/userStore";
import { userFiles } from "@/lib/apiPaths";
import { PROFILE, PASSWORD, reqJson, cookieOf, params } from "./support/accounts";



vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "demo-test-"));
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

const FIXED = new Date("2026-12-28T10:00:00.000Z");

describe("demo seed", () => {
  it("is a valid LearnerState v2 with stage 1 mostly mastered and stage 2 in progress", () => {
    const s = demoSeedState(FIXED);
    expect(validateLearnerState(s)).toBeNull();
    expect(s.unlocked).toEqual(expect.arrayContaining(["x2", "x11", "eleven_add"]));
    expect(s.skills.x2?.last20.length).toBe(20);
    expect(demoSeedAttempts(FIXED)).toHaveLength(2);
  });

  it("is pure: the same now gives the same state every time", () => {
    expect(demoSeedState(FIXED)).toEqual(demoSeedState(FIXED));
  });
});

describe("demo account", () => {
  it("POST /api/auth/demo creates the user, sets a session cookie and resets data to the same seed twice", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(FIXED);
    try {
      const first = await demo();
      expect(first.status).toBe(200);
      const body = await first.json();
      expect(body.user).toMatchObject({ email: "demo@mental-math.local", role: "learner", status: "approved", isDemo: true, group: "demo" });
      expect(first.headers.get("set-cookie")).toContain("mma_session=");
      const stateFile = userFiles(userDataDir(body.user.id)).state;
      const once = readJson(stateFile);

      // A learner changes the demo data, then the next newcomer resets it.
      fs.writeFileSync(stateFile, JSON.stringify({ ...(once as object), zeroHintStreak: 99 }));
      await demo();
      const twice = readJson(stateFile);
      expect(twice).toEqual(once);
      expect(twice).toEqual(demoSeedState(FIXED));
      expect(loadUsers().filter((u) => u.isDemo)).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("resets the assignment store to empty and the attempt log to the seed", async () => {
    const body = await (await demo()).json();
    const files = userFiles(userDataDir(body.user.id));
    expect(readJson<{ assignments: unknown[] }>(files.assignments)?.assignments).toEqual([]);
    expect(readJson<{ attempts: unknown[] }>(files.attempts)?.attempts).toHaveLength(2);
  });

  it("password sign-in to the demo email is blocked with 403 'Use Try the demo'", async () => {
    await demo();
    const res = await signin(reqJson("/api/auth/signin", "POST", { email: "demo@mental-math.local", password: PASSWORD }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Use Try the demo" });
  });

  it("the demo account is excluded from approvals and keeps the learner role", async () => {
    await signup(reqJson("/api/auth/signup", "POST", { name: "A", email: "a@example.com", password: PASSWORD, profile: PROFILE }));
    const adminCookie = cookieOf(await signin(reqJson("/api/auth/signin", "POST", { email: "a@example.com", password: PASSWORD })));
    const body = await (await demo()).json();
    const id = body.user.id as string;
    const reject = await patchUser(reqJson(`/api/admin/users/${id}`, "PATCH", { status: "rejected" }, adminCookie), params({ id }));
    expect(reject.status).toBe(422);
    const promote = await patchUser(reqJson(`/api/admin/users/${id}`, "PATCH", { role: "admin" }, adminCookie), params({ id }));
    expect(promote.status).toBe(422);
  });
});
