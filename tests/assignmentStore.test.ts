import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { initialState } from "@/lib/state";
import { buildAssignment, gradeSubmission } from "@/lib/assignments";
import { readJson, StateFileError } from "@/lib/atomicJson";
import { AssignmentError, type Assignment, type Submission } from "@/lib/assignmentTypes";
import { ITEM_NOTE_MAX, MAX_ASSIGNMENTS, MAX_SUBMISSIONS, OVERALL_MAX, addSubmission, createAssignment, getSubmission, loadAssignments, reviewSubmission, validateAssignmentStore } from "@/lib/assignmentStore";
import { ASSIGNMENTS_FILE, DATA_DIR } from "@/lib/apiPaths";
import type { AssignmentStore } from "@/lib/assignmentTypes";

// Store tests write to a throwaway directory, never to the real data/ folder.
vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "assignment-store-test-"));
  return {
    ...actual,
    DATA_DIR: dir,
    STATE_FILE: p.join(dir, "user-state.json"),
    ASSIGNMENTS_FILE: p.join(dir, "assignments.json"),
    UPLOADS_DIR: p.join(dir, "uploads"),
  };
});

const NOW = new Date("2026-12-28T10:00:00.000Z");
const newAssignment = (count = 3): Assignment =>
  buildAssignment({ state: initialState(NOW), count, seed: 5, now: NOW });

function makeSubmission(a: Assignment, submitted = "0"): Submission {
  const grade = gradeSubmission(a, [{ n: 1, submitted }]);
  return {
    id: crypto.randomUUID(),
    submittedAt: NOW.toISOString(),
    answers: [{ n: 1, submitted }],
    score: grade.score, total: grade.total, percent: grade.percent, perItem: grade.perItem,
    upload: null, status: "submitted",
    teacher: { reviewedAt: null, overall: "", items: {} },
  };
}

beforeEach(() => {
  for (const f of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, f), { recursive: true, force: true });
});

describe("assignment store: create and read", () => {
  it("returns an empty store when the file is missing", () => {
    expect(loadAssignments(DATA_DIR)).toEqual({ schemaVersion: 1, assignments: [] });
  });

  it("persists a created assignment to the file", async () => {
    const a = newAssignment();
    await createAssignment(DATA_DIR, a);
    expect(loadAssignments(DATA_DIR).assignments[0].assignment).toEqual(a);
    expect(readJson<AssignmentStore>(ASSIGNMENTS_FILE)?.assignments).toHaveLength(1);
  });

  it(`keeps at most ${MAX_ASSIGNMENTS} assignments, dropping the oldest`, async () => {
    const first = newAssignment(1);
    await createAssignment(DATA_DIR, first);
    for (let i = 0; i < MAX_ASSIGNMENTS; i++) await createAssignment(DATA_DIR, newAssignment(1));
    const ids = loadAssignments(DATA_DIR).assignments.map((r) => r.assignment.id);
    expect(ids).toHaveLength(MAX_ASSIGNMENTS);
    expect(ids).not.toContain(first.id);
  });

  it("throws StateFileError on corrupt JSON and leaves the file untouched", () => {
    fs.writeFileSync(ASSIGNMENTS_FILE, "{ not json");
    expect(() => loadAssignments(DATA_DIR)).toThrow(StateFileError);
    expect(fs.readFileSync(ASSIGNMENTS_FILE, "utf8")).toBe("{ not json");
  });

  it("validateAssignmentStore rejects a wrong schemaVersion and a malformed submission", () => {
    expect(() => validateAssignmentStore({ schemaVersion: 2, assignments: [] })).toThrow(StateFileError);
    const bad = { schemaVersion: 1, assignments: [{ assignment: newAssignment(1), submissions: [{ id: "x" }] }] };
    expect(() => validateAssignmentStore(bad)).toThrow(StateFileError);
  });
});

describe("assignment store: submissions", () => {
  it("rejects a submission for an unknown assignment with 404", async () => {
    await expect(addSubmission(DATA_DIR, crypto.randomUUID(), makeSubmission(newAssignment(1)))).rejects.toMatchObject({ status: 404 });
  });

  it("allows resubmission and keeps the history", async () => {
    const a = newAssignment();
    await createAssignment(DATA_DIR, a);
    await addSubmission(DATA_DIR, a.id, makeSubmission(a));
    const second = makeSubmission(a);
    await addSubmission(DATA_DIR, a.id, second);
    const subs = loadAssignments(DATA_DIR).assignments[0].submissions;
    expect(subs).toHaveLength(2);
    expect(getSubmission(DATA_DIR, a.id, second.id)?.id).toBe(second.id);
  });

  it(`keeps at most ${MAX_SUBMISSIONS} submissions per assignment`, async () => {
    const a = newAssignment();
    await createAssignment(DATA_DIR, a);
    const first = makeSubmission(a);
    await addSubmission(DATA_DIR, a.id, first);
    for (let i = 0; i < MAX_SUBMISSIONS; i++) await addSubmission(DATA_DIR, a.id, makeSubmission(a));
    const subs = loadAssignments(DATA_DIR).assignments[0].submissions;
    expect(subs).toHaveLength(MAX_SUBMISSIONS);
    expect(subs.map((s) => s.id)).not.toContain(first.id);
  });
});

describe("assignment store: review", () => {
  async function setup() {
    const a = newAssignment(3);
    await createAssignment(DATA_DIR, a);
    const sub = makeSubmission(a);
    await addSubmission(DATA_DIR, a.id, sub);
    return { a, sub };
  }

  it("stores the review, sets status reviewed and reviewedAt", async () => {
    const { a, sub } = await setup();
    const updated = await reviewSubmission(DATA_DIR, a.id, sub.id, { overall: "Good start", items: { "2": "Check the odd digit" } });
    expect(updated).toMatchObject({ status: "reviewed", teacher: { overall: "Good start", items: { "2": "Check the odd digit" } } });
    expect(Number.isNaN(Date.parse(updated.teacher.reviewedAt!))).toBe(false);
  });

  it(`rejects an overall note longer than ${OVERALL_MAX} characters`, async () => {
    const { a, sub } = await setup();
    await expect(reviewSubmission(DATA_DIR, a.id, sub.id, { overall: "x".repeat(OVERALL_MAX + 1), items: {} })).rejects.toBeInstanceOf(AssignmentError);
  });

  it(`rejects an item note longer than ${ITEM_NOTE_MAX} characters`, async () => {
    const { a, sub } = await setup();
    await expect(reviewSubmission(DATA_DIR, a.id, sub.id, { overall: "", items: { "1": "x".repeat(ITEM_NOTE_MAX + 1) } })).rejects.toMatchObject({ status: 422 });
  });

  it("rejects item keys that are not item numbers of the assignment", async () => {
    const { a, sub } = await setup();
    await expect(reviewSubmission(DATA_DIR, a.id, sub.id, { overall: "", items: { "99": "note" } })).rejects.toMatchObject({ status: 422 });
    await expect(reviewSubmission(DATA_DIR, a.id, sub.id, { overall: "", items: { "x": "note" } })).rejects.toMatchObject({ status: 422 });
  });

  it("returns 404 for unknown assignment or submission ids", async () => {
    const { a, sub } = await setup();
    await expect(reviewSubmission(DATA_DIR, crypto.randomUUID(), sub.id, { overall: "", items: {} })).rejects.toMatchObject({ status: 404 });
    await expect(reviewSubmission(DATA_DIR, a.id, crypto.randomUUID(), { overall: "", items: {} })).rejects.toMatchObject({ status: 404 });
  });
});
