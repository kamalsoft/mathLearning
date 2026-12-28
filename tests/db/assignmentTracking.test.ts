// Migration 007 (template identity, rotation period, start and duration, six-month template history).
// SQLite and JSON paths use temp directories only; the real data/ folder is never touched.
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Assignment, Submission } from "../../src/lib/assignmentTypes";
import { durationSeconds, uniquenessSince } from "../../src/lib/assignmentTracking";
import { validateAssignmentStore, createAssignment, listTemplateHistory, startAssignment, loadAssignments } from "../../src/lib/assignmentStore";
import { insertAssignment, insertSubmission, listAssignments, listTemplateHistory as sqlHistory, recordTemplateAssigned, setStartedAt } from "../../src/lib/db/repositories/assignments";
import { openTempDb, tempDir, type TempDb } from "../support/tempDb";
import { ulid, user } from "./helpers";

const NOW = new Date("2026-12-28T10:00:00.000Z");
let t: TempDb | null = null;
let savedStore: string | undefined;
beforeEach(() => { savedStore = process.env.MMA_STORE; delete process.env.MMA_STORE; });
afterEach(() => {
  t?.close(); t = null;
  if (savedStore === undefined) delete process.env.MMA_STORE; else process.env.MMA_STORE = savedStore;
});

const item = { n: 1, skill: "x2" as const, spec: { kind: "mul1" as const, skill: "x2" as const, a: 12345 }, prompt: "12345 × 2", answer: "24690" };
const assignment = (n: number, createdAt: string, extra: Partial<Assignment> = {}): Assignment => ({
  id: ulid(n), title: `Set ${n}`, level: 1, skills: ["x2"], seed: n, createdAt, items: [item], ...extra,
});
const submission = (n: number, submittedAt: string, durationSec: number | null = null): Submission => ({
  id: ulid(500 + n), submittedAt, answers: [{ n: 1, submitted: "24690" }], score: 1, total: 1, percent: 100,
  perItem: [{ n: 1, skill: "x2", submitted: "24690", expected: "24690", correct: true, errorTag: null }],
  upload: null, status: "submitted", teacher: { reviewedAt: null, overall: "", items: {} }, durationSec,
});
const columns = (db: TempDb["db"], table: string) =>
  (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

describe("migration 007 schema", () => {
  it("adds the tracking columns and the history table with its indexes", () => {
    t = openTempDb();
    expect(columns(t.db, "assignments")).toEqual(expect.arrayContaining(["template_id", "period_key", "tier", "started_at"]));
    expect(columns(t.db, "submissions")).toContain("duration_sec");
    expect(columns(t.db, "assignment_template_history")).toEqual(["user_id", "template_id", "assigned_at"]);
    const idx = (t.db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name IN ('assignments','assignment_template_history') ORDER BY name").all() as { name: string }[]).map((r) => r.name);
    expect(idx).toEqual(expect.arrayContaining(["assignments_user_template", "assignment_template_history_user_time"]));
  });

  it("rejects a tier outside easy, medium, hard and a duration outside 0 to 86400", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    expect(() => t!.db.prepare("INSERT INTO assignments (id, user_id, title, level, seed, created_at, tier) VALUES ('a', ?, 'x', 1, 1, '2026-01-01T00:00:00.000Z', 'expert')").run(uid)).toThrow(/CHECK/);
    insertAssignment(t.db, uid, assignment(1, "2026-01-01T00:00:00.000Z"));
    expect(() => insertSubmission(t!.db, uid, ulid(1), submission(1, "2026-01-02T00:00:00.000Z", 86401))).toThrow(/CHECK/);
  });
});

describe("six-month template history (SQLite)", () => {
  it("returns templates assigned inside the window and not older ones", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    recordTemplateAssigned(t.db, uid, "tpl-old", "2026-03-01T00:00:00.000Z");
    recordTemplateAssigned(t.db, uid, "tpl-edge", "2026-06-28T00:00:00.000Z");
    recordTemplateAssigned(t.db, uid, "tpl-new", "2026-10-01T00:00:00.000Z");
    const since = uniquenessSince(NOW);
    expect(since).toBe("2026-06-28T10:00:00.000Z");
    expect(sqlHistory(t.db, uid, since)).toEqual(["tpl-new"]);
    expect(sqlHistory(t.db, uid, "2026-06-28T00:00:00.000Z")).toEqual(["tpl-edge", "tpl-new"]);
  });

  it("is not capped: 60 template assignments keep 60 history rows while the assignments cap keeps 50", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    for (let n = 1; n <= 60; n++) {
      const at = new Date(Date.parse("2026-10-01T00:00:00.000Z") + n * 60_000).toISOString();
      insertAssignment(t.db, uid, assignment(n, at, { templateId: `tpl-${n}` }));
    }
    expect(listAssignments(t.db, uid)).toHaveLength(50);
    expect(sqlHistory(t.db, uid, uniquenessSince(NOW))).toHaveLength(60);
  });

  it("deletes history with the user (cascade)", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    recordTemplateAssigned(t.db, uid, "tpl-1", "2026-10-01T00:00:00.000Z");
    t.db.prepare("DELETE FROM users WHERE id = ?").run(uid);
    expect(t.db.prepare("SELECT count(*) AS n FROM assignment_template_history").get()).toEqual({ n: 0 });
  });
});

describe("start and duration", () => {
  it("setStartedAt keeps the first value and refuses another user's assignment", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    const other = user(t.db, 2);
    insertAssignment(t.db, uid, assignment(1, "2026-12-01T00:00:00.000Z"));
    expect(setStartedAt(t.db, uid, ulid(1), "2026-12-02T09:00:00.000Z")).toBe("2026-12-02T09:00:00.000Z");
    expect(setStartedAt(t.db, uid, ulid(1), "2026-12-02T10:00:00.000Z")).toBe("2026-12-02T09:00:00.000Z");
    expect(setStartedAt(t.db, other, ulid(1), "2026-12-02T11:00:00.000Z")).toBeNull();
    expect(listAssignments(t.db, uid)[0].assignment.startedAt).toBe("2026-12-02T09:00:00.000Z");
  });

  it("durationSec is null without startedAt and correct with it", () => {
    expect(durationSeconds(null, "2026-12-02T09:10:00.000Z")).toBeNull();
    expect(durationSeconds("2026-12-02T09:00:00.000Z", "2026-12-02T09:10:30.000Z")).toBe(630);
    expect(durationSeconds("2026-12-02T09:00:00.000Z", "2026-12-02T08:00:00.000Z")).toBeNull();
    expect(durationSeconds("2026-11-01T09:00:00.000Z", "2026-12-02T09:00:00.000Z")).toBeNull();
    t = openTempDb();
    const uid = user(t.db, 1);
    insertAssignment(t.db, uid, assignment(1, "2026-12-01T00:00:00.000Z"));
    insertSubmission(t.db, uid, ulid(1), submission(1, "2026-12-02T09:10:30.000Z", null));
    insertSubmission(t.db, uid, ulid(1), submission(2, "2026-12-02T09:20:00.000Z", 630));
    expect(listAssignments(t.db, uid)[0].submissions.map((s) => s.durationSec)).toEqual([null, 630]);
  });

  it("the JSON store keeps the first startedAt and the same history window", async () => {
    const dir = tempDir();
    try {
      await createAssignment(dir, assignment(1, "2026-12-01T00:00:00.000Z", { templateId: "tpl-json" }));
      await createAssignment(dir, assignment(2, "2026-01-01T00:00:00.000Z", { templateId: "tpl-old" }));
      expect(listTemplateHistory(dir, NOW)).toEqual(["tpl-json"]);
      expect(await startAssignment(dir, ulid(1), "2026-12-02T09:00:00.000Z")).toBe("2026-12-02T09:00:00.000Z");
      expect(await startAssignment(dir, ulid(1), "2026-12-02T10:00:00.000Z")).toBe("2026-12-02T09:00:00.000Z");
      expect(loadAssignments(dir).assignments[0].assignment.startedAt).toBe("2026-12-02T09:00:00.000Z");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("old data stays valid", () => {
  it("old SQLite rows read with null template, tier, start and duration fields", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    insertAssignment(t.db, uid, assignment(1, "2026-12-01T00:00:00.000Z"));
    insertSubmission(t.db, uid, ulid(1), submission(1, "2026-12-02T00:00:00.000Z"));
    const [rec] = listAssignments(t.db, uid);
    expect(rec.assignment).toMatchObject({ templateId: null, periodKey: null, tier: null, startedAt: null });
    expect(rec.submissions[0].durationSec).toBeNull();
  });

  it("an old JSON file without the new fields validates, and a bad tier or template history is refused", () => {
    const old = { schemaVersion: 1, assignments: [{ assignment: assignment(1, "2026-12-01T00:00:00.000Z"), submissions: [] }] };
    expect(() => validateAssignmentStore(old)).not.toThrow();
    const badTier = { ...old, assignments: [{ assignment: assignment(1, "2026-12-01T00:00:00.000Z", { tier: "expert" as never }), submissions: [] }] };
    expect(() => validateAssignmentStore(badTier)).toThrow();
    expect(() => validateAssignmentStore({ ...old, templateHistory: [{ templateId: 5 }] })).toThrow();
  });
});
