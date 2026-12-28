import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { AccountError, findUserByEmail, loadUsers, signUp, type SignUpInput } from "@/lib/auth/userStore";
import { createSession, destroySession, getSessionUser } from "@/lib/auth/sessions";
import { clearFailures, isRateLimited, recordFailure } from "@/lib/auth/rateLimit";
import { DATA_DIR, STATE_FILE, ATTEMPTS_FILE, SESSION_LOG_FILE, ASSIGNMENTS_FILE, userDataDir } from "@/lib/apiPaths";

// Auth tests write to a throwaway directory, never to the real data/ folder.
vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "auth-test-"));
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
    userDataDir: (id: string) => p.join(dir, "users", id),
  };
});

const PROFILE = { ageBand: "25-44", studyLevel: "professional", goal: "Mental arithmetic", dailyMinutes: 15, timezone: "Europe/London", reminders: true };
const input = (email: string, extra: Partial<SignUpInput> = {}): SignUpInput => ({ name: "Asha", email, password: "correct-horse-1", profile: PROFILE, ...extra });

beforeEach(() => {
  for (const f of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, f), { recursive: true, force: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("password hashing", () => {
  it("stores the scrypt format and verifies the right password", async () => {
    const hash = await hashPassword("correct-horse-1");
    expect(hash.startsWith("scrypt$16384$8$1$")).toBe(true);
    expect(await verifyPassword("correct-horse-1", hash)).toBe(true);
  });

  it("rejects a wrong password and a malformed stored hash", async () => {
    const hash = await hashPassword("correct-horse-1");
    expect(await verifyPassword("wrong-password-2", hash)).toBe(false);
    expect(await verifyPassword("correct-horse-1", "not-a-hash")).toBe(false);
  });
});

describe("signUp validation", () => {
  it("returns field errors for every bad field and creates no account", async () => {
    const err = await signUp({ name: "", email: "not-an-email", password: "short", profile: { ...PROFILE, ageBand: "99", dailyMinutes: 90, timezone: "Mars/Olympus" } }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AccountError);
    expect((err as AccountError).status).toBe(422);
    expect(Object.keys((err as AccountError).fields ?? {}).sort()).toEqual(
      ["email", "name", "password", "profile.ageBand", "profile.dailyMinutes", "profile.timezone"].sort(),
    );
    expect(loadUsers()).toEqual([]);
  });

  it("accepts an empty goal and enforces the 10-character password minimum", async () => {
    await expect(signUp(input("a@example.com", { profile: { ...PROFILE, goal: "" } }))).resolves.toMatchObject({ email: "a@example.com" });
    const err = await signUp(input("b@example.com", { password: "123456789" })).catch((e: unknown) => e);
    expect((err as AccountError).fields).toHaveProperty("password");
  });

  it("never returns the password hash", async () => {
    const user = await signUp(input("c@example.com"));
    expect(user).not.toHaveProperty("passwordHash");
  });
});

describe("duplicate email", () => {
  it("rejects a second account with the same email in any letter case with the generic 409", async () => {
    await signUp(input("dup@example.com"));
    const err = await signUp(input("DUP@example.com")).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AccountError);
    expect((err as AccountError).status).toBe(409);
    expect((err as AccountError).message).toBe("Could not create account with these details");
    expect(loadUsers()).toHaveLength(1);
  });
});

describe("roles", () => {
  it("makes the first user admin and later users learners", async () => {
    const first = await signUp(input("admin@example.com"));
    const second = await signUp(input("learner@example.com"));
    expect(first.role).toBe("admin");
    expect(second.role).toBe("learner");
    expect(findUserByEmail("learner@example.com")?.role).toBe("learner");
  });
});

describe("migration of pre-accounts data", () => {
  it("copies the top-level files into the admin folder, stamps old submissions, and leaves the originals alone", async () => {
    fs.writeFileSync(STATE_FILE, JSON.stringify({ schemaVersion: 2, legacy: "state" }));
    fs.writeFileSync(ATTEMPTS_FILE, JSON.stringify({ schemaVersion: 1, attempts: [] }));
    fs.writeFileSync(SESSION_LOG_FILE, JSON.stringify({ schemaVersion: 1, sessions: [] }));
    fs.writeFileSync(ASSIGNMENTS_FILE, JSON.stringify({ schemaVersion: 1, assignments: [{ assignment: { id: "a" }, submissions: [{ id: "s", upload: null }] }] }));

    const admin = await signUp(input("admin@example.com"));
    const dir = userDataDir(admin.id);
    expect(JSON.parse(fs.readFileSync(path.join(dir, "user-state.json"), "utf8"))).toEqual({ schemaVersion: 2, legacy: "state" });
    expect(fs.existsSync(path.join(dir, "quiz-attempts.json"))).toBe(true);
    expect(fs.existsSync(path.join(dir, "session-logs.json"))).toBe(true);
    const copiedAssignments = JSON.parse(fs.readFileSync(path.join(dir, "assignments.json"), "utf8"));
    expect(copiedAssignments.assignments[0].submissions[0].userId).toBe(admin.id);

    expect(JSON.parse(fs.readFileSync(STATE_FILE, "utf8"))).toEqual({ schemaVersion: 2, legacy: "state" });
    expect(JSON.parse(fs.readFileSync(ASSIGNMENTS_FILE, "utf8")).assignments[0].submissions[0]).not.toHaveProperty("userId");
  });

  it("does not copy anything into a later user's folder", async () => {
    fs.writeFileSync(STATE_FILE, JSON.stringify({ schemaVersion: 2 }));
    await signUp(input("admin@example.com"));
    const learner = await signUp(input("learner@example.com"));
    expect(fs.existsSync(path.join(userDataDir(learner.id), "user-state.json"))).toBe(false);
  });
});

describe("sessions", () => {
  it("creates a session that resolves to the user, and stores only the hash of the token", async () => {
    const user = await signUp(input("s@example.com"));
    const token = await createSession(user.id);
    expect(await getSessionUser(token)).toMatchObject({ id: user.id });
    const stored = fs.readFileSync(path.join(DATA_DIR, "sessions.json"), "utf8");
    expect(stored).not.toContain(token);
  });

  it("rejects a session after 14 days and prunes it", async () => {
    const user = await signUp(input("exp@example.com"));
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-28T10:00:00.000Z"));
    const token = await createSession(user.id);
    vi.setSystemTime(new Date("2026-12-28T10:00:00.000Z").getTime() + 13 * 86400000);
    expect(await getSessionUser(token)).not.toBeNull();
    vi.setSystemTime(new Date("2026-12-28T10:00:00.000Z").getTime() + 15 * 86400000);
    expect(await getSessionUser(token)).toBeNull();
    const file = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "sessions.json"), "utf8"));
    expect(Object.keys(file.sessions)).toHaveLength(0);
  });

  it("destroySession ends the session", async () => {
    const user = await signUp(input("d@example.com"));
    const token = await createSession(user.id);
    await destroySession(token);
    expect(await getSessionUser(token)).toBeNull();
  });
});

describe("sign-in rate limit", () => {
  it("blocks after 5 failures in 15 minutes and frees up after the window", () => {
    const t0 = Date.parse("2026-12-28T10:00:00.000Z");
    for (let i = 0; i < 4; i++) recordFailure("rl@example.com", t0);
    expect(isRateLimited("rl@example.com", t0)).toBe(false);
    recordFailure("rl@example.com", t0);
    expect(isRateLimited("rl@example.com", t0 + 1000)).toBe(true);
    expect(isRateLimited("rl@example.com", t0 + 15 * 60 * 1000)).toBe(false);
    clearFailures("rl@example.com");
  });
});
