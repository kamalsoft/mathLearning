// The app's data functions with MMA_STORE=sqlite, against a temp database. Checks the flag path end to end.
import path from "node:path";
import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb } from "../../src/lib/db/connection";
import { StaleStateError } from "../../src/lib/db/errors";
import { signUp, findUserByEmail, updateUserByAdmin, createDemoUser } from "../../src/lib/auth/userStore";
import { createSession, getSessionUser, destroySession } from "../../src/lib/auth/sessions";
import { isRateLimited, recordFailure, clearFailures } from "../../src/lib/auth/rateLimit";
import { persistLearnerState, readStoredState, readAttempts, appendAttempt, appendSessionLog } from "../../src/lib/userDataStore";
import { loadRules, storeRules } from "../../src/lib/rulesStore";
import { loadPath, storePath } from "../../src/lib/pathStore";
import { createMessage, messagesForUser, markMessageRead, loadMessages } from "../../src/lib/messageStore";
import { createAssignment, loadAssignments } from "../../src/lib/assignmentStore";
import { resetDemoData } from "../../src/lib/demoStore";
import { userDataDir } from "../../src/lib/apiPaths";
import { initialState } from "../../src/lib/state";
import { summarizeAttempt } from "../../src/lib/reportScoring";
import { DEFAULT_RULES } from "../../src/lib/rules";
import { DEFAULT_PATH } from "../../src/lib/path";
import { tempDir } from "../support/tempDb";
import type { Assignment } from "../../src/lib/assignmentTypes";

const profile = { ageBand: "25-44", studyLevel: "self-taught", goal: "practice", dailyMinutes: 15, timezone: "UTC", reminders: false } as const;
const PASSWORD = "correct-horse-1";
const saved = { store: process.env.MMA_STORE, file: process.env.MMA_DB_FILE };
let dir = "";

beforeAll(() => {
  dir = tempDir("mma-flag-");
  process.env.MMA_STORE = "sqlite";
  process.env.MMA_DB_FILE = path.join(dir, "mma.sqlite");
});

afterAll(() => {
  closeDb();
  process.env.MMA_STORE = saved.store;
  process.env.MMA_DB_FILE = saved.file;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("MMA_STORE=sqlite", () => {
  let adminId = "";
  let learnerId = "";

  it("signs up the first account as an approved admin and later accounts as pending", async () => {
    const admin = await signUp({ name: "Admin", email: "Admin@Example.io", password: PASSWORD, profile });
    const learner = await signUp({ name: "Learner", email: "learner@example.io", password: PASSWORD, profile });
    adminId = admin.id;
    learnerId = learner.id;
    expect(admin).toMatchObject({ role: "admin", status: "approved", email: "admin@example.io" });
    expect(learner).toMatchObject({ role: "learner", status: "pending" });
    await expect(signUp({ name: "Dup", email: "learner@example.io", password: PASSWORD, profile })).rejects.toMatchObject({ status: 409 });
  });

  it("refuses a session for a pending account and allows it after approval", async () => {
    const token = await createSession(learnerId);
    expect(await getSessionUser(token)).toBeNull();
    await updateUserByAdmin(adminId, learnerId, { status: "approved", group: "Class A" });
    expect(await getSessionUser(token)).toMatchObject({ id: learnerId, group: "Class A" });
    await destroySession(token);
    expect(await getSessionUser(token)).toBeNull();
    await expect(updateUserByAdmin(adminId, adminId, { role: "learner" })).rejects.toMatchObject({ status: 422 });
    expect(findUserByEmail("learner@example.io")?.passwordHash).toBeTruthy();
  });

  it("counts sign-in failures in the database", () => {
    const email = "rate@example.io";
    for (let i = 0; i < 5; i++) recordFailure(email);
    expect(isRateLimited(email)).toBe(true);
    clearFailures(email);
    expect(isRateLimited(email)).toBe(false);
  });

  it("saves and reads the learner state with a stale-write guard", () => {
    const dirOfLearner = userDataDir(learnerId);
    const state = { ...initialState(new Date("2026-01-01T00:00:00Z"), learnerId), unlocked: ["x2", "x11"] as const, updatedAt: "2026-01-02T00:00:00.000Z" };
    persistLearnerState(dirOfLearner, { ...state, unlocked: ["x2", "x11"] as never });
    expect(readStoredState(dirOfLearner)).toMatchObject({ userId: learnerId, unlocked: ["x2", "x11"], updatedAt: "2026-01-02T00:00:00.000Z" });
    expect(() => persistLearnerState(dirOfLearner, { ...state, updatedAt: "2025-12-31T00:00:00.000Z" } as never)).toThrow(StaleStateError);
  });

  it("appends attempts and drill entries, and reads attempts oldest first", () => {
    const dirOfLearner = userDataDir(learnerId);
    const a = summarizeAttempt([{ skill: "x2", correct: true, latencyMs: 1500, errorTag: null, expected: "24", submitted: "24" }], null, "2026-01-02T10:00:00.000Z", "att_flag_1");
    appendAttempt(dirOfLearner, a);
    appendSessionLog(dirOfLearner, { skill: "x2", correct: true, errorTag: null, latencyMs: 1500, hintsUsed: 0, at: "2026-01-02T10:01:00.000Z" });
    expect(readAttempts(dirOfLearner)).toEqual([a]);
  });

  it("stores rules and the learning path in the database", () => {
    const next = { ...DEFAULT_RULES, stages: DEFAULT_RULES.stages.map((s) => ({ ...s, masteryWindow: 25 })) as typeof DEFAULT_RULES.stages };
    storeRules(next, adminId);
    expect(loadRules()).toEqual(next);
    storePath(DEFAULT_PATH);
    expect(loadPath()).toEqual(DEFAULT_PATH);
  });

  it("sends a message to everyone and shows the learner its read flag", async () => {
    const m = await createMessage({ title: "Hello", body: "Welcome", audience: "all" }, adminId);
    expect(loadMessages().messages.map((x) => x.id)).toContain(m.id);
    const learner = await getSessionUserFor(learnerId);
    expect(messagesForUser(learner).find((x) => x.id === m.id)).toMatchObject({ read: false });
    await markMessageRead(m.id, learner);
    expect(messagesForUser(learner).find((x) => x.id === m.id)).toMatchObject({ read: true });
  });

  it("creates and lists an assignment for a learner", async () => {
    const dirOfLearner = userDataDir(learnerId);
    const assignment: Assignment = { id: "00000000-0000-4000-8000-0000000000c1", title: "Flag test", level: 1, skills: ["x2"], seed: 3,
      createdAt: "2026-01-03T00:00:00.000Z", items: [{ n: 1, skill: "x2", spec: { kind: "mul1", skill: "x2", a: 12 }, prompt: "12 × 2", answer: "24" }] };
    await createAssignment(dirOfLearner, assignment);
    // SQLite returns null for the migration 007 fields on rows written without them
    expect(loadAssignments(dirOfLearner).assignments.map((r) => r.assignment)).toEqual([{ ...assignment, templateId: null, periodKey: null, tier: null, startedAt: null }]);
  });

  it("resets the demo account to its seed", async () => {
    const { user: demo } = await createDemoUser(new Date("2026-06-01T00:00:00Z"));
    expect(demo).toMatchObject({ isDemo: true, status: "approved", group: "demo", role: "learner" });
    resetDemoData(userDataDir(demo.id), new Date("2026-06-01T00:00:00Z"), demo.id);
    expect(readStoredState(userDataDir(demo.id))).toMatchObject({ schemaVersion: 2 });
    expect(readAttempts(userDataDir(demo.id))).toHaveLength(2);
  });

  it("two demo visitors in the same millisecond both get their seed attempts", async () => {
    const at = new Date("2026-06-02T00:00:00Z");
    const a = await createDemoUser(at);
    const b = await createDemoUser(at);
    expect(a.user.id).not.toBe(b.user.id);
    resetDemoData(userDataDir(a.user.id), at, a.user.id);
    resetDemoData(userDataDir(b.user.id), at, b.user.id);
    expect(readAttempts(userDataDir(a.user.id))).toHaveLength(2);
    expect(readAttempts(userDataDir(b.user.id))).toHaveLength(2);
  });
});

async function getSessionUserFor(id: string) {
  const token = await createSession(id);
  const user = await getSessionUser(token);
  if (!user) throw new Error("learner should be approved in this test");
  return user;
}
