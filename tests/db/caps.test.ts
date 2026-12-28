import { afterEach, describe, expect, it } from "vitest";
import { summarizeAttempt, type AttemptSummary, type QuizItemResult } from "../../src/lib/reportScoring";
import { insertAttempt } from "../../src/lib/db/repositories/attempts";
import { insertSessionLog } from "../../src/lib/db/repositories/sessionLogs";
import { insertMessage } from "../../src/lib/db/repositories/messages";
import { insertAssignment, insertSubmission, listAssignments, pendingTombstones } from "../../src/lib/db/repositories/assignments";
import { insertFailure, countFailures } from "../../src/lib/db/repositories/rateLimits";
import { getLearnerState, saveLearnerState } from "../../src/lib/db/repositories/learnerState";
import { initialState } from "../../src/lib/state";
import { emptyProgress } from "../../src/lib/skills";
import type { Assignment, Submission } from "../../src/lib/assignmentTypes";
import { openTempDb, type TempDb } from "../support/tempDb";
import { ulid, user, count } from "./helpers";

let t: TempDb | null = null;
afterEach(() => { t?.close(); t = null; });

const item: QuizItemResult = { skill: "x2", correct: true, latencyMs: 1000, errorTag: null, expected: "24", submitted: "24" };
const attemptAt = (i: number): AttemptSummary => ({ ...summarizeAttempt([item], null, new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(), `att_${i}`) });

const assignment = (n: number): Assignment => ({
  id: ulid(n), title: `A${n}`, level: 1, skills: ["x2"], seed: n, createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString(),
  items: [{ n: 1, skill: "x2", spec: { kind: "mul1", skill: "x2", a: 12345 }, prompt: "12345 × 2", answer: "24690" }],
});

const submission = (n: number, file: string | null): Submission => ({
  id: ulid(100000 + n), submittedAt: new Date(Date.UTC(2026, 0, 2, 0, 0, n)).toISOString(), answers: [{ n: 1, submitted: "24690" }],
  score: 1, total: 1, percent: 100,
  perItem: [{ n: 1, skill: "x2", submitted: "24690", expected: "24690", correct: true, errorTag: null }],
  upload: file ? { file, mime: "image/png", bytes: 10, originalName: "work.png" } : null,
  status: "submitted", teacher: { reviewedAt: null, overall: "", items: {} },
});

describe("caps enforced by triggers", () => {
  it("keeps 200 attempts per user, newest", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    for (let i = 0; i < 205; i++) insertAttempt(t.db, uid, attemptAt(i));
    expect(count(t.db, "attempts")).toBe(200);
    const ids = (t.db.prepare("SELECT id FROM attempts ORDER BY at").all() as { id: string }[]).map((r) => r.id);
    expect(ids[0]).toBe("att_5");
  });

  it("keeps 500 session logs per user", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    for (let i = 0; i < 505; i++) insertSessionLog(t.db, uid, { skill: "x2", correct: true, latencyMs: i, at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString() });
    expect(count(t.db, "session_logs")).toBe(500);
  });

  it("keeps 200 messages globally", () => {
    t = openTempDb();
    const admin = user(t.db, 1, "admin");
    for (let i = 0; i < 205; i++) {
      insertMessage(t.db, { id: ulid(5000 + i), createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(), title: "t", body: "b", audience: "all", from: admin });
    }
    expect(count(t.db, "messages")).toBe(200);
  });

  it("keeps 20 submissions per assignment and tombstones the upload files of the dropped rows", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    insertAssignment(t.db, uid, assignment(1));
    for (let i = 0; i < 22; i++) insertSubmission(t.db, uid, ulid(1), submission(i, `${ulid(7000 + i)}.png`));
    expect(count(t.db, "submissions")).toBe(20);
    expect(pendingTombstones(t.db)).toHaveLength(2);
  });

  it("keeps 50 assignments per user; deleting one by the cap cascades to its submissions, which tombstone their files", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    insertAssignment(t.db, uid, assignment(1));
    insertSubmission(t.db, uid, ulid(1), { ...submission(0, null), upload: { file: "00000000-0000-4000-8000-00000000abcd.pdf", mime: "application/pdf", bytes: 5, originalName: "a.pdf" } });
    for (let n = 2; n <= 51; n++) insertAssignment(t.db, uid, assignment(n));
    expect(count(t.db, "assignments")).toBe(50);
    expect(count(t.db, "submissions")).toBe(0);
    expect(pendingTombstones(t.db)).toEqual(["00000000-0000-4000-8000-00000000abcd.pdf"]);
    expect(listAssignments(t.db, uid).map((r) => r.assignment.id)).not.toContain(ulid(1));
  });

  it("keeps 50 skill history rows and 50 latency samples per user", () => {
    t = openTempDb();
    const uid = user(t.db, 1);
    const base = initialState(new Date("2026-01-01T00:00:00Z"), uid);
    const p = { ...emptyProgress(), attempts: 60, correct: 60, last20: Array.from({ length: 60 }, () => true) };
    saveLearnerState(t.db, uid, { ...base, skills: { x2: p }, recentLatencyMs: Array.from({ length: 60 }, (_, i) => i), updatedAt: "2026-01-02T00:00:00.000Z" });
    expect(count(t.db, "skill_history")).toBe(50);
    expect(count(t.db, "latency_samples")).toBe(50);
    expect(getLearnerState(t.db, uid)?.recentLatencyMs).toHaveLength(50);
  });

  it("prunes rate-limit failures older than 15 minutes on insert", () => {
    t = openTempDb();
    const now = Date.UTC(2026, 0, 1);
    insertFailure(t.db, "a@example.io", now - 16 * 60 * 1000);
    insertFailure(t.db, "a@example.io", now);
    expect(count(t.db, "rate_limits")).toBe(1);
    expect(countFailures(t.db, "a@example.io", now - 15 * 60 * 1000)).toBe(1);
  });
});
