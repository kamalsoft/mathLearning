import { afterEach, describe, expect, it } from "vitest";
import { summarizeAttempt, type QuizItemResult } from "../../src/lib/reportScoring";
import { DEFAULT_RULES } from "../../src/lib/rules";
import { DEFAULT_PATH } from "../../src/lib/path";
import { initialState } from "../../src/lib/state";
import { emptyProgress } from "../../src/lib/skills";
import type { Assignment, Submission } from "../../src/lib/assignmentTypes";
import { findUserByEmail, findUserById, insertUser, listUserRows, listUsers, setLastSignIn, updateAccess, updateProfile } from "../../src/lib/db/repositories/users";
import { ensureGroup, listGroups } from "../../src/lib/db/repositories/groups";
import { insertSession, findSession, pruneSessions, deleteSession } from "../../src/lib/db/repositories/sessions";
import { getLearnerState, saveLearnerState, clearLearnerState } from "../../src/lib/db/repositories/learnerState";
import { insertAttempt, listAttempts, clearAttempts } from "../../src/lib/db/repositories/attempts";
import { insertSessionLog, clearSessionLogs } from "../../src/lib/db/repositories/sessionLogs";
import { insertAssignment, insertSubmission, listAssignments, saveReview, pendingTombstones, clearTombstone, deleteAssignments } from "../../src/lib/db/repositories/assignments";
import { getRules, saveRules, getPath, savePath } from "../../src/lib/db/repositories/rulesPath";
import { insertMessage, listAllMessages, listVisibleMessages, markRead } from "../../src/lib/db/repositories/messages";
import { openTempDb, type TempDb } from "../support/tempDb";
import { ulid, user } from "./helpers";

let t: TempDb | null = null;
afterEach(() => { t?.close(); t = null; });

const profile = { ageBand: "18-24" as const, studyLevel: "college" as const, goal: "speed", dailyMinutes: 20, timezone: "Europe/London", reminders: true };
const newUser = (db: TempDb["db"], n: number, extra: { role?: "admin" | "learner"; group?: string | null; isDemo?: boolean; status?: "pending" | "approved" | "rejected" } = {}) => {
  const u = { id: ulid(n), email: `u${n}@example.io`, name: `U${n}`, passwordHash: "scrypt-hash", role: extra.role ?? "learner", status: extra.status ?? "approved",
    group: extra.group ?? null, isDemo: extra.isDemo ?? false, createdAt: "2026-01-01T00:00:00.000Z", lastSignInAt: null, theme: "system" as const, profile };
  insertUser(db, u);
  return u;
};

describe("users, groups and sessions", () => {
  it("round-trips a user and finds it by lower-case email", () => {
    t = openTempDb();
    const u = newUser(t.db, 1, { group: "Class A" });
    expect(findUserByEmail(t.db, u.email)).toEqual(u);
    expect(findUserById(t.db, u.id)).toEqual(u);
    expect(listUsers(t.db)).toEqual([u]);
    const { passwordHash: _hash, ...publicU } = u;
    expect(listUserRows(t.db)).toEqual([publicU]);
    expect(listUserRows(t.db)[0]).not.toHaveProperty("passwordHash");
    expect(listGroups(t.db)).toEqual(["Class A"]);
  });

  it("updates profile, access and sign-in time", () => {
    t = openTempDb();
    const u = newUser(t.db, 1);
    updateProfile(t.db, u.id, "New name", { ...profile, goal: "accuracy" });
    updateAccess(t.db, { id: u.id, role: "learner", status: "rejected", group: "Team B", isDemo: false });
    setLastSignIn(t.db, u.id, "2026-02-01T00:00:00.000Z");
    const after = findUserById(t.db, u.id);
    expect(after).toMatchObject({ name: "New name", status: "rejected", group: "Team B", lastSignInAt: "2026-02-01T00:00:00.000Z" });
    expect(after?.profile.goal).toBe("accuracy");
  });

  it("stores groups as a table and reuses them", () => {
    t = openTempDb();
    ensureGroup(t.db, "Demo");
    ensureGroup(t.db, "demo");
    expect(listGroups(t.db)).toEqual(["Demo"]);
  });

  it("stores a session by token hash, finds it, prunes expired ones and deletes on sign-out", () => {
    t = openTempDb();
    const u = newUser(t.db, 1);
    const h = "a".repeat(64);
    insertSession(t.db, h, u.id, "2026-01-01T00:00:00.000Z", "2026-01-15T00:00:00.000Z");
    insertSession(t.db, "b".repeat(64), u.id, "2025-01-01T00:00:00.000Z", "2025-01-02T00:00:00.000Z");
    expect(findSession(t.db, h)).toEqual({ userId: u.id, expiresAt: "2026-01-15T00:00:00.000Z" });
    expect(pruneSessions(t.db, "2026-01-02T00:00:00.000Z")).toBe(1);
    deleteSession(t.db, h);
    expect(findSession(t.db, h)).toBeUndefined();
  });
});

describe("learner state, attempts and session logs", () => {
  it("round-trips a learner state and replaces it on save", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    const state = {
      ...initialState(new Date("2026-01-01T00:00:00Z"), uid),
      activeSkill: "x11" as const,
      unlocked: ["x2", "x11"] as ("x2" | "x11")[],
      skills: { x2: { ...emptyProgress(), attempts: 3, correct: 2, last20: [true, false, true], box: 2, dueAt: "2026-01-03T00:00:00.000Z", lastPracticedAt: "2026-01-02T00:00:00.000Z", mod9Checks: 1 } },
      openErrorTags: { missed_odd_plus_5: 2 },
      zeroHintStreak: 4, bestZeroHintStreak: 6,
      recentLatencyMs: [1200, 900, 1500],
      updatedAt: "2026-01-02T00:00:00.000Z",
    };
    saveLearnerState(t.db, uid, state);
    expect(getLearnerState(t.db, uid)).toEqual(state);
    saveLearnerState(t.db, uid, { ...state, zeroHintStreak: 0, skills: {}, unlocked: ["x2"], updatedAt: "2026-01-03T00:00:00.000Z" });
    const again = getLearnerState(t.db, uid);
    expect(again?.skills).toEqual({});
    expect(again?.unlocked).toEqual(["x2"]);
    clearLearnerState(t.db, uid);
    expect(getLearnerState(t.db, uid)).toBeNull();
  });

  it("refuses an older state than the stored one", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    const s = initialState(new Date("2026-01-01T00:00:00Z"), uid);
    saveLearnerState(t.db, uid, { ...s, updatedAt: "2026-01-05T00:00:00.000Z" });
    expect(() => saveLearnerState(t!.db, uid, { ...s, updatedAt: "2026-01-04T00:00:00.000Z" })).toThrow(/stale write/);
  });

  it("refuses an unknown error tag in the open tags", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    const s = initialState(new Date("2026-01-01T00:00:00Z"), uid);
    expect(() => saveLearnerState(t!.db, uid, { ...s, openErrorTags: { made_up: 1 } as never })).toThrow(/unknown error tag/);
  });

  it("round-trips attempts with their items and tags, oldest first", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    const items: QuizItemResult[] = [
      { skill: "x11", correct: false, latencyMs: 3900, errorTag: "wrong_rule_formula", expected: "1518", submitted: "1528" },
      { skill: "x2", correct: true, latencyMs: 2100, errorTag: null, expected: "2468", submitted: "2468" },
    ];
    const first = summarizeAttempt(items, null, "2026-01-01T10:00:00.000Z", "att_1");
    const second = summarizeAttempt([items[1]], first, "2026-01-02T10:00:00.000Z", "att_2");
    insertAttempt(t.db, uid, first);
    insertAttempt(t.db, uid, second);
    expect(listAttempts(t.db, uid)).toEqual([first, second]);
    clearAttempts(t.db, uid);
    expect(listAttempts(t.db, uid)).toEqual([]);
  });

  it("refuses an attempt with an unknown error tag", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    const a = summarizeAttempt([{ skill: "x2", correct: false, latencyMs: 1, errorTag: "nope", expected: "1", submitted: "2" }], null, "2026-01-01T10:00:00.000Z", "att_x");
    expect(() => insertAttempt(t!.db, uid, a)).toThrow(/unknown error tag/);
  });

  it("stores session log entries, de-duplicated by source key, and clears them", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    const e = { skill: "x2" as const, correct: true, errorTag: null, latencyMs: 900, hintsUsed: 0, at: "2026-01-01T00:00:00.000Z" };
    expect(insertSessionLog(t.db, uid, e, "k1")).toBe(true);
    expect(insertSessionLog(t.db, uid, e, "k1")).toBe(false);
    expect(t.db.prepare("SELECT hints_used, latency_ms FROM session_logs").get()).toEqual({ hints_used: 0, latency_ms: 900 });
    clearSessionLogs(t.db, uid);
    expect(t.db.prepare("SELECT count(*) AS n FROM session_logs").get()).toEqual({ n: 0 });
  });
});

describe("assignments and submissions", () => {
  const assignment: Assignment = {
    id: ulid(10), title: "Week 3", level: 2, skills: ["x2", "mod9"], seed: 42, createdAt: "2026-01-01T00:00:00.000Z",
    items: [
      { n: 1, skill: "x2", spec: { kind: "mul1", skill: "x2", a: 12345 }, prompt: "12345 × 2", answer: "24690" },
      { n: 2, skill: "mod9", spec: { kind: "mod9", skill: "mod9", a: 12, b: 34, claimed: 1 }, prompt: "check", answer: "pass" },
    ],
  };
  const submission: Submission = {
    id: ulid(20), submittedAt: "2026-01-02T00:00:00.000Z", answers: [{ n: 1, submitted: "24690" }, { n: 2, submitted: "fail" }],
    score: 1, total: 2, percent: 50,
    perItem: [
      { n: 1, skill: "x2", submitted: "24690", expected: "24690", correct: true, errorTag: null },
      { n: 2, skill: "mod9", submitted: "fail", expected: "pass", correct: false, errorTag: "digit_sum_mismatch" },
    ],
    upload: { file: "00000000-0000-4000-8000-0000000000ab.png", mime: "image/png", bytes: 99, originalName: "work.png" },
    status: "submitted", teacher: { reviewedAt: null, overall: "", items: {} },
  };

  it("round-trips an assignment with items, skills and a submission", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    insertAssignment(t.db, uid, assignment);
    insertSubmission(t.db, uid, assignment.id, submission);
    const [rec] = listAssignments(t.db, uid);
    expect(rec.assignment).toEqual({ ...assignment, templateId: null, periodKey: null, tier: null, startedAt: null });
    expect(rec.submissions).toEqual([{ ...submission, userId: uid, durationSec: null }]);
  });

  it("saves a teacher review, marks the submission reviewed, and replaces the notes on a second review", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    insertAssignment(t.db, uid, assignment);
    insertSubmission(t.db, uid, assignment.id, submission);
    saveReview(t.db, submission.id, { reviewedAt: "2026-01-03T00:00:00.000Z", overall: "Good start", items: { "2": "Check the digit sum" } });
    saveReview(t.db, submission.id, { reviewedAt: "2026-01-04T00:00:00.000Z", overall: "Better", items: { "1": "Well done" } });
    const sub = listAssignments(t.db, uid)[0].submissions[0];
    expect(sub.status).toBe("reviewed");
    expect(sub.teacher).toEqual({ reviewedAt: "2026-01-04T00:00:00.000Z", overall: "Better", items: { "1": "Well done" } });
  });

  it("queues upload tombstones when an assignment is deleted and clears them one by one", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    insertAssignment(t.db, uid, assignment);
    insertSubmission(t.db, uid, assignment.id, submission);
    deleteAssignments(t.db, uid);
    expect(pendingTombstones(t.db)).toEqual([submission.upload?.file]);
    clearTombstone(t.db, submission.upload?.file ?? "");
    expect(pendingTombstones(t.db)).toEqual([]);
  });
});

describe("rules, path and messages", () => {
  it("round-trips the rules and reads defaults from the seed", () => {
    t = openTempDb();
    expect(getRules(t.db)).toEqual(DEFAULT_RULES);
    const uid = user(t.db, 1, "admin");
    const next = { ...DEFAULT_RULES, stages: DEFAULT_RULES.stages.map((s) => ({ ...s, masteryWindow: 30 })) as typeof DEFAULT_RULES.stages };
    saveRules(t.db, next, uid, "2026-01-05T00:00:00.000Z");
    expect(getRules(t.db)).toEqual(next);
  });

  it("round-trips the learning path and keeps each skill in one stage", () => {
    t = openTempDb();
    expect(getPath(t.db)).toEqual(DEFAULT_PATH);
    const moved = { ...DEFAULT_PATH, stages: { ...DEFAULT_PATH.stages, "2": ["x2", ...DEFAULT_PATH.stages["2"]] } }; // x2 is in stage 1 too
    expect(() => savePath(t!.db, moved as typeof DEFAULT_PATH)).toThrow(/UNIQUE constraint/);
    const ok = { ...DEFAULT_PATH, stages: { ...DEFAULT_PATH.stages, "1": ["x2", "x11", "x12", "x5", "x6", "x7", "x9", "x8", "x4", "x3", "mod9"], "2": ["eleven_add"] } };
    savePath(t.db, ok as typeof DEFAULT_PATH);
    expect(getPath(t.db)?.stages["1"]).toContain("mod9");
  });

  it("shows a learner only the messages for everyone, their group or themselves, with a read flag", () => {
    t = openTempDb();
    const admin = newUser(t.db, 1, { role: "admin" }).id;
    const a = newUser(t.db, 2, { group: "Class A" }).id;
    const b = newUser(t.db, 3, { group: "Class B" }).id;
    ensureGroup(t.db, "Class A");
    ensureGroup(t.db, "Class B");
    const base = { createdAt: "2026-01-01T00:00:00.000Z", title: "t", body: "b", from: admin };
    insertMessage(t.db, { ...base, id: ulid(30), audience: "all" });
    insertMessage(t.db, { ...base, id: ulid(31), audience: "group", group: "Class A", createdAt: "2026-01-02T00:00:00.000Z" });
    insertMessage(t.db, { ...base, id: ulid(32), audience: "user", userId: b, createdAt: "2026-01-03T00:00:00.000Z" });

    const seenByA = listVisibleMessages(t.db, a, "Class A").map((m) => m.id);
    expect(seenByA.sort()).toEqual([ulid(30), ulid(31)].sort());
    expect(listVisibleMessages(t.db, b, "Class B").map((m) => m.id).sort()).toEqual([ulid(30), ulid(32)].sort());

    expect(markRead(t.db, ulid(31), a, "Class A", "2026-01-04T00:00:00.000Z")).toBe(true);
    expect(markRead(t.db, ulid(31), b, "Class B", "2026-01-04T00:00:00.000Z")).toBe(false);
    const feed = listVisibleMessages(t.db, a, "Class A");
    expect(feed.find((m) => m.id === ulid(31))?.readBy).toEqual([a]);
    expect(feed.find((m) => m.id === ulid(30))?.readBy).toEqual([]);

    const all = listAllMessages(t.db);
    expect(all.find((m) => m.id === ulid(31))?.readBy).toEqual([a]);
    expect(all.find((m) => m.id === ulid(32))?.userId).toBe(b);
  });
});
