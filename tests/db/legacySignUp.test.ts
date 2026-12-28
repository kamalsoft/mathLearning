// SQLite sign-up: the first account becomes admin and takes over the pre-accounts JSON (copy, not move, idempotent).
// Uses a temp database and a temp source folder. Never reads or writes the real data/ folder.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "../../src/lib/db/connection";
import { importJson } from "../../src/lib/db/importJson";
import { getLearnerState } from "../../src/lib/db/repositories/learnerState";
import { listAttempts } from "../../src/lib/db/repositories/attempts";
import { signUp } from "../../src/lib/auth/userStore";
import { initialState } from "../../src/lib/state";
import { summarizeAttempt } from "../../src/lib/reportScoring";
import { tempDir } from "../support/tempDb";
import { count } from "./helpers";

const profile = { ageBand: "25-44", studyLevel: "self-taught", goal: "practice", dailyMinutes: 15, timezone: "UTC", reminders: false } as const;
const PASSWORD = "correct-horse-1";
const saved = { store: process.env.MMA_STORE, file: process.env.MMA_DB_FILE, data: process.env.MMA_DATA_DIR };
const dirs: string[] = [];

afterEach(() => {
  closeDb();
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  process.env.MMA_STORE = saved.store;
  process.env.MMA_DB_FILE = saved.file;
  process.env.MMA_DATA_DIR = saved.data;
});

// A pre-accounts folder: the four top-level per-learner files. badState writes one unreadable file.
function legacyFolder(badState = false): string {
  const src = tempDir("mma-legacy-src-");
  dirs.push(src);
  const attempt = summarizeAttempt([{ skill: "x2", correct: true, latencyMs: 2000, errorTag: null, expected: "24", submitted: "24" }], null, "2026-05-30T10:00:00.000Z", "att_1");
  const write = (name: string, data: unknown) => fs.writeFileSync(path.join(src, name), JSON.stringify(data, null, 2));
  write("user-state.json", initialState(new Date("2026-05-01T00:00:00Z"), "usr_local"));
  write("quiz-attempts.json", { schemaVersion: 1, attempts: [attempt] });
  write("session-logs.json", { schemaVersion: 1, sessions: [{ skill: "x2", correct: true, errorTag: null, latencyMs: 1500, hintsUsed: 0, at: "2026-05-30T10:00:00.000Z" }] });
  write("assignments.json", { schemaVersion: 1, assignments: [] });
  if (badState) fs.writeFileSync(path.join(src, "user-state.json"), "{not json");
  return src;
}

const hashes = (dir: string) => Object.fromEntries(
  fs.readdirSync(dir).sort().map((f) => [f, crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex")]),
);

// Points the app at a fresh temp database and the given source folder.
function useSources(src: string): void {
  closeDb();
  const dbDir = tempDir("mma-legacy-db-");
  dirs.push(dbDir);
  process.env.MMA_STORE = "sqlite";
  process.env.MMA_DB_FILE = path.join(dbDir, "mma.sqlite");
  process.env.MMA_DATA_DIR = src;
}

describe("SQLite sign-up takes over the pre-accounts JSON", () => {
  it("makes the first account the admin and copies the four files into its rows, leaving the files as they were", async () => {
    const src = legacyFolder();
    const before = hashes(src);
    useSources(src);
    const admin = await signUp({ name: "Admin", email: "admin@example.io", password: PASSWORD, profile });
    expect(admin).toMatchObject({ role: "admin", status: "approved" });
    const db = getDb();
    expect(getLearnerState(db, admin.id)).not.toBeNull();
    expect(listAttempts(db, admin.id)).toHaveLength(1);
    expect(count(db, "session_logs")).toBe(1);
    expect(count(db, "import_runs")).toBe(4);
    expect(hashes(src)).toEqual(before);
  });

  it("copies nothing for later accounts", async () => {
    const src = legacyFolder();
    useSources(src);
    const admin = await signUp({ name: "Admin", email: "admin@example.io", password: PASSWORD, profile });
    const learner = await signUp({ name: "Learner", email: "learner@example.io", password: PASSWORD, profile });
    const db = getDb();
    expect(learner).toMatchObject({ role: "learner", status: "pending" });
    expect(getLearnerState(db, learner.id)).toBeNull();
    expect(listAttempts(db, learner.id)).toHaveLength(0);
    expect(listAttempts(db, admin.id)).toHaveLength(1);
    expect(count(db, "session_logs")).toBe(1);
    expect(count(db, "import_runs")).toBe(4);
  });

  it("does not copy the same content twice", async () => {
    const src = legacyFolder();
    useSources(src);
    const admin = await signUp({ name: "Admin", email: "admin@example.io", password: PASSWORD, profile });
    const db = getDb();
    const again = importJson(db, { sourceDir: src, legacyOwnerId: admin.id });
    expect(again.imported).toEqual([]);
    expect(again.skipped).toHaveLength(4);
    expect(count(db, "session_logs")).toBe(1);
    expect(listAttempts(db, admin.id)).toHaveLength(1);
  });

  it("a failed copy does not block sign-up: no partial rows, and the files are untouched", async () => {
    const src = legacyFolder(true);
    const before = hashes(src);
    useSources(src);
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const admin = await signUp({ name: "Admin", email: "admin@example.io", password: PASSWORD, profile });
    const db = getDb();
    expect(admin).toMatchObject({ role: "admin", status: "approved" });
    expect(getLearnerState(db, admin.id)).toBeNull();
    expect(count(db, "session_logs")).toBe(0);
    expect(count(db, "import_runs")).toBe(0);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(hashes(src)).toEqual(before);
  });

  it("a Phase 2 failure rolls back its rows and keeps the account; a rerun after the fix imports each file once", async () => {
    const src = legacyFolder();
    // The submission's upload is not in uploads/. Phase 1 passes, Phase 2 writes, then reconciliation fails and the copy rolls back.
    const upload = "00000000-0000-4000-8000-0000000000aa.png";
    const submission = { id: "00000000-0000-4000-8000-0000000000bb", submittedAt: "2026-05-31T00:00:00.000Z", answers: [{ n: 1, submitted: "24690" }], score: 1, total: 1, percent: 100,
      perItem: [{ n: 1, skill: "x2", submitted: "24690", expected: "24690", correct: true, errorTag: null }],
      upload: { file: upload, mime: "image/png", bytes: 4, originalName: "work.png" }, status: "submitted", teacher: { reviewedAt: null, overall: "", items: {} } };
    const assignment = { assignment: { id: "00000000-0000-4000-8000-0000000000cc", title: "Practice", level: 1, skills: ["x2"], seed: 7, createdAt: "2026-05-25T00:00:00.000Z",
      items: [{ n: 1, skill: "x2", spec: { kind: "mul1", skill: "x2", a: 12345 }, prompt: "12345 × 2", answer: "24690" }] }, submissions: [submission] };
    fs.writeFileSync(path.join(src, "assignments.json"), JSON.stringify({ schemaVersion: 1, assignments: [assignment] }));
    useSources(src);
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const admin = await signUp({ name: "Admin", email: "admin@example.io", password: PASSWORD, profile });
    const db = getDb();
    expect(admin).toMatchObject({ role: "admin", status: "approved" });
    expect(String(logged.mock.calls[0]?.[0])).toContain(`upload ${upload} is referenced but missing from uploads/`);
    expect(count(db, "users")).toBe(1);
    expect(getLearnerState(db, admin.id)).toBeNull();
    expect(count(db, "session_logs")).toBe(0);
    expect(count(db, "assignments")).toBe(0);
    expect(count(db, "import_runs")).toBe(0);

    // Fix the file, then rerun the importer the way the cut-over import step does.
    fs.mkdirSync(path.join(src, "uploads"), { recursive: true });
    fs.writeFileSync(path.join(src, "uploads", upload), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const first = importJson(db, { sourceDir: src, legacyOwnerId: admin.id });
    expect(first.imported).toHaveLength(4);
    expect(first.mismatches).toEqual([]);
    expect(getLearnerState(db, admin.id)).not.toBeNull();
    expect(listAttempts(db, admin.id)).toHaveLength(1);
    expect(count(db, "session_logs")).toBe(1);
    expect(count(db, "assignments")).toBe(1);
    expect(count(db, "import_runs")).toBe(4);

    const again = importJson(db, { sourceDir: src, legacyOwnerId: admin.id });
    expect(again.imported).toEqual([]);
    expect(count(db, "session_logs")).toBe(1);
    expect(count(db, "assignments")).toBe(1);
    expect(count(db, "import_runs")).toBe(4);
  });
});
