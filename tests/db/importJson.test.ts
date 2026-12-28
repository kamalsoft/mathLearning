import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { importJson, ImportError, snapshotJson } from "../../src/lib/db/importJson";
import { tableCounts } from "../../src/lib/db/repositories/counts";
import { findUserByEmail, insertUser } from "../../src/lib/db/repositories/users";
import { getLearnerState } from "../../src/lib/db/repositories/learnerState";
import { listAssignments } from "../../src/lib/db/repositories/assignments";
import { listAllMessages } from "../../src/lib/db/repositories/messages";
import { summarizeAttempt } from "../../src/lib/reportScoring";
import { initialState } from "../../src/lib/state";
import { emptyProgress } from "../../src/lib/skills";
import { DEFAULT_PATH } from "../../src/lib/path";
import { DEFAULT_RULES } from "../../src/lib/rules";
import { openTempDb, tempDir, type TempDb } from "../support/tempDb";
import { ulid } from "./helpers";

let t: TempDb | null = null;
let src: string | null = null;
afterEach(() => {
  t?.close(); t = null;
  if (src) fs.rmSync(src, { recursive: true, force: true });
  src = null;
});

const NOW = new Date("2026-06-01T00:00:00.000Z");
const ADMIN = ulid(1);
const LEARNER = ulid(2);
const UPLOAD = "00000000-0000-4000-8000-0000000000aa.png";
const HASH_LIVE = "a".repeat(64);
const HASH_OLD = "b".repeat(64);

const writeJson = (p: string, data: unknown) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(data, null, 2)); };

// A complete legacy data folder: two accounts (one legacy record with no status and no isDemo), every per-user file, rules, path, messages, sessions, one upload.
function fixture(dir: string, opts: { withUpload?: boolean; badState?: boolean } = {}): void {
  const attempt = summarizeAttempt([{ skill: "x2", correct: true, latencyMs: 2000, errorTag: null, expected: "24", submitted: "24" }], null, "2026-05-30T10:00:00.000Z", "att_1");
  const state = { ...initialState(new Date("2026-05-01T00:00:00Z"), LEARNER), skills: { x2: { ...emptyProgress(), attempts: 5, correct: 4, last20: [true, true, false, true, true] } }, unlocked: ["x2", "x11"], updatedAt: "2026-05-30T00:00:00.000Z" };
  const profile = { ageBand: "25-44", studyLevel: "self-taught", goal: "practice", dailyMinutes: 15, timezone: "UTC", reminders: false };
  writeJson(path.join(dir, "users.json"), { schemaVersion: 1, users: [
    { id: ADMIN, email: "admin@example.io", name: "Admin", passwordHash: "h", role: "admin", profile, createdAt: "2026-05-01T00:00:00.000Z" },
    { id: LEARNER, email: "learner@example.io", name: "Learner", passwordHash: "h", role: "learner", profile, createdAt: "2026-05-02T00:00:00.000Z", status: "pending", group: "Class A", isDemo: false, lastSignInAt: null },
  ] });
  writeJson(path.join(dir, "sessions.json"), { schemaVersion: 1, sessions: {
    [HASH_LIVE]: { userId: ADMIN, createdAt: "2026-05-30T00:00:00.000Z", expiresAt: "2026-06-10T00:00:00.000Z" },
    [HASH_OLD]: { userId: ADMIN, createdAt: "2026-04-01T00:00:00.000Z", expiresAt: "2026-04-15T00:00:00.000Z" },
  } });
  writeJson(path.join(dir, "rules.json"), DEFAULT_RULES);
  writeJson(path.join(dir, "path.json"), DEFAULT_PATH);
  writeJson(path.join(dir, "messages.json"), { schemaVersion: 1, messages: [
    { id: ulid(10), createdAt: "2026-05-20T00:00:00.000Z", title: "Welcome", body: "Hello all", audience: "all", from: ADMIN, readBy: [ADMIN] },
    { id: ulid(11), createdAt: "2026-05-21T00:00:00.000Z", title: "Class A", body: "Group note", audience: "group", group: "Class A", from: ADMIN, readBy: [] },
  ] });
  writeJson(path.join(dir, "users", ADMIN, "quiz-attempts.json"), { schemaVersion: 1, attempts: [attempt] });
  writeJson(path.join(dir, "users", LEARNER, "user-state.json"), opts.badState ? { ...state, schemaVersion: 2, activeSkill: "nope" } : state);
  const entry = { skill: "x2", correct: true, errorTag: null, latencyMs: 1800, hintsUsed: 0, at: "2026-05-30T09:00:00.000Z" };
  writeJson(path.join(dir, "users", LEARNER, "session-logs.json"), { schemaVersion: 1, sessions: [entry, { ...entry, at: "2026-05-30T09:01:00.000Z" }, entry] });
  const submission = { id: ulid(20), submittedAt: "2026-05-31T00:00:00.000Z", answers: [{ n: 1, submitted: "24690" }], score: 1, total: 1, percent: 100,
    perItem: [{ n: 1, skill: "x2", submitted: "24690", expected: "24690", correct: true, errorTag: null }],
    upload: { file: UPLOAD, mime: "image/png", bytes: 4, originalName: "work.png" }, status: "submitted", teacher: { reviewedAt: null, overall: "", items: {} } };
  writeJson(path.join(dir, "users", ADMIN, "assignments.json"), { schemaVersion: 1, assignments: [{
    assignment: { id: ulid(30), title: "Practice", level: 1, skills: ["x2"], seed: 7, createdAt: "2026-05-25T00:00:00.000Z",
      items: [{ n: 1, skill: "x2", spec: { kind: "mul1", skill: "x2", a: 12345 }, prompt: "12345 × 2", answer: "24690" }] },
    submissions: [submission],
  }] });
  if (opts.withUpload !== false) {
    fs.mkdirSync(path.join(dir, "uploads"), { recursive: true });
    fs.writeFileSync(path.join(dir, "uploads", UPLOAD), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  }
}

const fileHashes = (dir: string): Record<string, string> => {
  const out: Record<string, string> = {};
  const walk = (d: string) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else out[path.relative(dir, p)] = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
    }
  };
  walk(dir);
  return out;
};

describe("JSON cut-over importer", () => {
  it("imports a full legacy folder, applies the legacy defaults and reconciles every count", () => {
    t = openTempDb();
    src = tempDir("mma-src-");
    fixture(src);
    const report = importJson(t.db, { sourceDir: src, now: NOW });
    expect(report.rejects).toEqual([]);
    expect(report.mismatches).toEqual([]);
    expect(report.imported).toEqual(expect.arrayContaining(["users.json", "sessions.json", "messages.json", `users/${LEARNER}/user-state.json`, `users/${LEARNER}/session-logs.json`]));
    expect(report.counts).toMatchObject({ users: 2, sessions: 1, attempts: 1, session_logs: 2, learner_state: 1, assignments: 1, submissions: 1, messages: 2, message_reads: 1, groups: 1 });
    expect(report.skipped.some((s) => s.includes("expired"))).toBe(true);

    const admin = findUserByEmail(t.db, "admin@example.io");
    expect(admin).toMatchObject({ status: "approved", isDemo: false, group: null, role: "admin" });
    expect(findUserByEmail(t.db, "learner@example.io")).toMatchObject({ status: "pending", group: "Class A" });
    expect(getLearnerState(t.db, LEARNER)?.unlocked).toEqual(["x2", "x11"]);
    expect(listAssignments(t.db, ADMIN)[0].submissions[0].upload?.file).toBe(UPLOAD);
    expect(listAllMessages(t.db).find((m) => m.title === "Welcome")?.readBy).toEqual([ADMIN]);
  });

  it("is idempotent: a second run imports nothing and changes no counts", () => {
    t = openTempDb();
    src = tempDir("mma-src-");
    fixture(src);
    const first = importJson(t.db, { sourceDir: src, now: NOW });
    const before = tableCounts(t.db);
    const second = importJson(t.db, { sourceDir: src, now: NOW });
    expect(second.imported).toEqual([]);
    expect(second.rejects).toEqual([]);
    expect(second.skipped.length).toBeGreaterThanOrEqual(first.imported.length);
    expect(tableCounts(t.db)).toEqual(before);
  });

  it("copies and never moves or edits the source files", () => {
    t = openTempDb();
    src = tempDir("mma-src-");
    fixture(src);
    const before = fileHashes(src);
    importJson(t.db, { sourceDir: src, now: NOW });
    expect(fileHashes(src)).toEqual(before);
  });

  it("snapshotJson copies the JSON and the users folder into a dated backup folder", () => {
    t = openTempDb();
    src = tempDir("mma-src-");
    fixture(src);
    const backups = path.join(tempDir("mma-bk-"), "backups");
    const dest = snapshotJson(src, backups, new Date("2026-06-01T10:15:30Z"));
    expect(path.basename(dest)).toBe("json-20260601-101530");
    expect(fs.readFileSync(path.join(dest, "users.json"))).toEqual(fs.readFileSync(path.join(src, "users.json")));
    expect(fs.existsSync(path.join(dest, "users", LEARNER, "user-state.json"))).toBe(true);
    expect(fs.existsSync(path.join(src, "users.json"))).toBe(true);
    fs.rmSync(path.dirname(backups), { recursive: true, force: true });
  });

  it("rolls the whole import back when one record is invalid, and reports it", () => {
    t = openTempDb();
    src = tempDir("mma-src-");
    fixture(src, { badState: true });
    let caught: ImportError | null = null;
    try { importJson(t.db, { sourceDir: src, now: NOW }); } catch (e) { caught = e as ImportError; }
    expect(caught).toBeInstanceOf(ImportError);
    expect(caught?.report.rejects.map((r) => r.file)).toContain(`users/${LEARNER}/user-state.json`);
    expect(tableCounts(t.db).users).toBe(0);
    expect(tableCounts(t.db).import_runs).toBeUndefined();
  });

  it("aborts and rolls back when the database holds rows the JSON does not (reconciliation)", () => {
    t = openTempDb();
    src = tempDir("mma-src-");
    fixture(src);
    insertUser(t.db, { id: ulid(99), email: "extra@example.io", name: "Extra", passwordHash: "h", role: "learner", status: "approved", group: null, isDemo: false,
      createdAt: "2026-05-01T00:00:00.000Z", lastSignInAt: null, profile: { ageBand: "25-44", studyLevel: "other", goal: "g", dailyMinutes: 15, timezone: "UTC", reminders: false } });
    let caught: ImportError | null = null;
    try { importJson(t.db, { sourceDir: src, now: NOW }); } catch (e) { caught = e as ImportError; }
    expect(caught?.report.mismatches.some((m) => m.startsWith("users: JSON 2, database 3"))).toBe(true);
    expect(findUserByEmail(t.db, "admin@example.io")).toBeUndefined();
    expect(tableCounts(t.db).users).toBe(1);
  });

  it("aborts when an uploaded file referenced by a submission is missing from uploads/", () => {
    t = openTempDb();
    src = tempDir("mma-src-");
    fixture(src, { withUpload: false });
    let caught: ImportError | null = null;
    try { importJson(t.db, { sourceDir: src, now: NOW }); } catch (e) { caught = e as ImportError; }
    expect(caught?.report.mismatches).toContain(`upload ${UPLOAD} is referenced but missing from uploads/`);
    expect(tableCounts(t.db).users).toBe(0);
  });

  it("maps the pre-accounts top-level files to the first admin when the admin folder has no copy", () => {
    t = openTempDb();
    src = tempDir("mma-src-");
    fixture(src);
    fs.rmSync(path.join(src, "users", ADMIN, "quiz-attempts.json"));
    writeJson(path.join(src, "quiz-attempts.json"), { schemaVersion: 1, attempts: [summarizeAttempt([{ skill: "x2", correct: true, latencyMs: 900, errorTag: null, expected: "1", submitted: "1" }], null, "2026-05-30T10:00:00.000Z", "att_legacy")] });
    const report = importJson(t.db, { sourceDir: src, now: NOW });
    expect(report.mismatches).toEqual([]);
    expect(t.db.prepare("SELECT user_id FROM attempts WHERE id = 'att_legacy'").get()).toEqual({ user_id: ADMIN });
  });
});
