import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DATA_DIR, SESSIONS_FILE, USERS_FILE, userDataDir } from "@/lib/apiPaths";
import { readJson, writeJsonAtomic } from "@/lib/atomicJson";
import { DEMO_MAX_ACCOUNTS, loadUsers, type Profile, type User } from "@/lib/auth/userStore";
import { createSession } from "@/lib/auth/sessions";
import { startDemoVisitor } from "@/lib/demoStore";

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "demo-visitor-test-"));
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
    DEMO_ACCESS_FILE: p.join(dir, "demo-access.json"),
    userDataDir: (id: string) => p.join(dir, "users", id),
  };
});

beforeEach(() => {
  for (const f of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, f), { recursive: true, force: true });
});

const NOW = new Date("2026-12-28T10:00:00.000Z");
const HOUR = 60 * 60 * 1000;

describe("per-visitor demo accounts", () => {
  it("two visits give two different accounts", async () => {
    const a = await startDemoVisitor(NOW);
    const b = await startDemoVisitor(NOW);
    expect(a.id).not.toBe(b.id);
    expect(a.email).not.toBe(b.email);
    expect(loadUsers().filter((u) => u.isDemo).map((u) => u.id).sort()).toEqual([a.id, b.id].sort());
  });

  it("removes demo accounts older than 24 hours with their sessions and data, and keeps younger ones", async () => {
    const old = await startDemoVisitor(new Date(NOW.getTime() - 25 * HOUR));
    const young = await startDemoVisitor(new Date(NOW.getTime() - 23 * HOUR));
    await createSession(old.id);
    expect(fs.existsSync(userDataDir(old.id))).toBe(true);

    const fresh = await startDemoVisitor(NOW);

    const ids = loadUsers().map((u) => u.id);
    expect(ids).not.toContain(old.id);
    expect(ids).toEqual(expect.arrayContaining([young.id, fresh.id]));
    expect(fs.existsSync(userDataDir(old.id))).toBe(false);
    const sessions = readJson<{ sessions: Record<string, { userId: string }> }>(SESSIONS_FILE)?.sessions ?? {};
    expect(Object.values(sessions).some((s) => s.userId === old.id)).toBe(false);
  });

  it("keeps at most 200 demo accounts by removing the oldest", async () => {
    const profile: Profile = { ageBand: "25-44", studyLevel: "self-taught", goal: "", dailyMinutes: 15, timezone: "UTC", reminders: false };
    // 200 recent demo accounts, minute-spaced; index 0 is the newest.
    const seeded: User[] = Array.from({ length: DEMO_MAX_ACCOUNTS }, (_, i) => ({
      id: randomUUID(),
      email: `demo-seed-${i}@demo.mental-math.local`,
      name: "Demo learner",
      passwordHash: "x",
      role: "learner",
      profile,
      createdAt: new Date(NOW.getTime() - (i + 1) * 60_000).toISOString(),
      status: "approved",
      group: "demo",
      isDemo: true,
      lastSignInAt: null,
    }));
    writeJsonAtomic(USERS_FILE, { schemaVersion: 1, users: seeded });
    const oldest = seeded[seeded.length - 1];

    const fresh = await startDemoVisitor(NOW);

    const demos = loadUsers().filter((u) => u.isDemo);
    expect(demos).toHaveLength(DEMO_MAX_ACCOUNTS);
    expect(demos.map((u) => u.id)).toContain(fresh.id);
    expect(demos.map((u) => u.id)).not.toContain(oldest.id);
  });
});
