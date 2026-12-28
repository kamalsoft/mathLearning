// Assignment store: <userDir>/assignments.json via readJson/writeJsonAtomic. The caller passes the user's directory.
// Mutations run through one promise queue so concurrent requests cannot interleave writes.
// Keeps at most 50 assignments and 20 submissions per assignment (oldest dropped, their uploads deleted).
import { readJson, StateFileError, writeJsonAtomic } from "./atomicJson";
import { userDataDir, userFiles, userIdFromDir } from "./apiPaths";
import fs from "node:fs";
import path from "node:path";
import { isUploadFileName, removeUpload } from "./assignmentUpload";
import { getDb, inTransaction, sqliteStore } from "./db/connection";
import * as repo from "./db/repositories/assignments";
import { SKILL_ORDER, type SkillId } from "./skills";
import { AssignmentError, type Assignment, type AssignmentRecord, type AssignmentStore, type Submission } from "./assignmentTypes";
import { uniquenessSince } from "./assignmentTracking";

export const MAX_ASSIGNMENTS = 50;
export const MAX_SUBMISSIONS = 20;
export const OVERALL_MAX = 1000;
export const ITEM_NOTE_MAX = 500;

const EMPTY: AssignmentStore = { schemaVersion: 1, assignments: [] };
const MIMES = ["image/jpeg", "image/png", "application/pdf"];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
const isIso = (v: unknown) => typeof v === "string" && !Number.isNaN(Date.parse(v));
const isSkill = (v: unknown) => SKILL_ORDER.includes(v as SkillId);
const isOptional = (v: unknown, check: (x: unknown) => boolean) => v === undefined || v === null || check(v);
const isTier = (v: unknown) => v === "easy" || v === "medium" || v === "hard";

// Structural check of the file on read. Malformed data throws StateFileError; the routes map it to 500.
function ok(cond: boolean): asserts cond {
  if (!cond) throw new StateFileError("assignments.json");
}

export function validateAssignmentStore(raw: unknown): AssignmentStore {
  ok(isObj(raw) && raw.schemaVersion === 1 && Array.isArray(raw.assignments));
  for (const rec of raw.assignments as unknown[]) {
    ok(isObj(rec) && isObj(rec.assignment) && Array.isArray(rec.submissions));
    const a = rec.assignment as Record<string, unknown>;
    ok(typeof a.id === "string" && typeof a.title === "string" && isCount(a.level) && (a.level as number) >= 1 && (a.level as number) <= 5);
    ok(Array.isArray(a.skills) && a.skills.every(isSkill) && isCount(a.seed) && isIso(a.createdAt) && Array.isArray(a.items));
    // tracking fields (migration 007) are optional: old files have none
    ok(isOptional(a.templateId, (v) => typeof v === "string") && isOptional(a.periodKey, (v) => typeof v === "string")
      && isOptional(a.tier, isTier) && isOptional(a.startedAt, isIso));
    for (const it of a.items as unknown[]) {
      ok(isObj(it) && isCount(it.n) && (it.n as number) >= 1 && isSkill(it.skill) && isObj(it.spec));
      ok(typeof it.prompt === "string" && typeof it.answer === "string");
    }
    for (const s of rec.submissions as unknown[]) {
      ok(isObj(s) && typeof s.id === "string" && isIso(s.submittedAt) && Array.isArray(s.answers) && Array.isArray(s.perItem));
      ok(isCount(s.score) && isCount(s.total) && isCount(s.percent) && (s.status === "submitted" || s.status === "reviewed"));
      ok(isOptional(s.durationSec, (v) => isCount(v) && (v as number) <= 86400));
      ok(s.userId === undefined || typeof s.userId === "string");
      ok(s.upload === null || (isObj(s.upload) && typeof s.upload.file === "string" && isUploadFileName(s.upload.file)
        && MIMES.includes(s.upload.mime as string) && isCount(s.upload.bytes) && typeof s.upload.originalName === "string"));
      ok(isObj(s.teacher) && (s.teacher.reviewedAt === null || isIso(s.teacher.reviewedAt)) && typeof s.teacher.overall === "string" && isObj(s.teacher.items));
    }
  }
  ok(raw.templateHistory === undefined || (Array.isArray(raw.templateHistory) && raw.templateHistory.every((h) =>
    isObj(h) && typeof h.templateId === "string" && isIso(h.assignedAt))));
  return raw as unknown as AssignmentStore;
}

export function loadAssignments(userDir: string): AssignmentStore {
  if (sqliteStore()) return { schemaVersion: 1, assignments: repo.listAssignments(getDb(), userIdFromDir(userDir)) };
  const raw = readJson<unknown>(userFiles(userDir).assignments);
  if (raw === null) return { ...EMPTY, assignments: [] };
  return validateAssignmentStore(raw);
}

// Template ids assigned in the six-month uniqueness window ending at now.
export function listTemplateHistory(userDir: string, now: Date): string[] {
  const since = uniquenessSince(now);
  if (sqliteStore()) return repo.listTemplateHistory(getDb(), userIdFromDir(userDir), since);
  const hist = loadAssignments(userDir).templateHistory ?? [];
  return [...new Set(hist.filter((h) => h.assignedAt >= since).map((h) => h.templateId))].sort();
}

export function getAssignment(userDir: string, assignmentId: string): Assignment | null {
  return loadAssignments(userDir).assignments.find((r) => r.assignment.id === assignmentId)?.assignment ?? null;
}

// Admin routes get only the assignment id, so find the learner whose folder holds it (SQLite: the row's user_id).
export function findAssignment(assignmentId: string): { userDir: string; assignment: Assignment } | null {
  if (sqliteStore()) {
    const row = getDb().prepare("SELECT user_id FROM assignments WHERE id = ?").get(assignmentId) as { user_id: string } | undefined;
    if (!row) return null;
    const userDir = userDataDir(row.user_id);
    const assignment = getAssignment(userDir, assignmentId);
    return assignment ? { userDir, assignment } : null;
  }
  // The users folder is the parent of every user folder; userDataDir is the only place that knows its path.
  const usersRoot = path.dirname(userDataDir("00000000-0000-0000-0000-000000000000"));
  if (!fs.existsSync(usersRoot)) return null;
  for (const id of fs.readdirSync(usersRoot)) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) continue;
    const userDir = userDataDir(id);
    const assignment = getAssignment(userDir, assignmentId);
    if (assignment) return { userDir, assignment };
  }
  return null;
}

export function getSubmission(userDir: string, assignmentId: string, submissionId: string): Submission | null {
  const rec = loadAssignments(userDir).assignments.find((r) => r.assignment.id === assignmentId);
  return rec?.submissions.find((s) => s.id === submissionId) ?? null;
}

let queue: Promise<unknown> = Promise.resolve();
function serialize<T>(task: () => T): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => undefined);
  return run;
}

// SQLite: the caps delete old rows in a trigger; the files they referenced are unlinked here, from the tombstone list.
export function sweepUploads(): void {
  const db = getDb();
  for (const file of repo.pendingTombstones(db)) {
    removeUpload(file);
    repo.clearTombstone(db, file);
  }
}

export function createAssignment(userDir: string, assignment: Assignment): Promise<Assignment> {
  return serialize(() => insertLocked(userDir, assignment));
}

// The learner's one open assignment (no submission yet). A second one is refused with 409 unless replace is true,
// in which case the open ones are removed first. Submitted assignments are never touched.
export function assignNext(userDir: string, assignment: Assignment, replace: boolean): Promise<Assignment> {
  return serialize(() => {
    const open = sqliteStore()
      ? repo.listAssignments(getDb(), userIdFromDir(userDir)).filter(isOpen)
      : loadAssignments(userDir).assignments.filter(isOpen);
    if (open.length > 0 && !replace) {
      throw new AssignmentError("This learner already has an open assignment. Replace it to assign a new one.", 409);
    }
    if (sqliteStore()) {
      const uid = userIdFromDir(userDir);
      inTransaction(() => {
        for (const r of open) repo.deleteAssignment(getDb(), uid, r.assignment.id);
      });
    } else if (open.length > 0) {
      const store = loadAssignments(userDir);
      store.assignments = store.assignments.filter((r) => !isOpen(r));
      writeJsonAtomic(userFiles(userDir).assignments, store);
    }
    return insertLocked(userDir, assignment);
  });
}

const isOpen = (r: AssignmentRecord) => r.submissions.length === 0;

// Caller must hold the queue (serialize).
function insertLocked(userDir: string, assignment: Assignment): Assignment {
  if (sqliteStore()) {
    repo.insertAssignment(getDb(), userIdFromDir(userDir), assignment);
    sweepUploads();
    return assignment;
  }
  const store = loadAssignments(userDir);
  if (assignment.templateId) {
    store.templateHistory = [...(store.templateHistory ?? []), { templateId: assignment.templateId, assignedAt: assignment.createdAt }];
  }
  const kept = [...store.assignments, { assignment, submissions: [] }];
  const dropped = kept.slice(0, Math.max(0, kept.length - MAX_ASSIGNMENTS));
  store.assignments = kept.slice(-MAX_ASSIGNMENTS);
  writeJsonAtomic(userFiles(userDir).assignments, store);
  // Unlink only after the write succeeds, so a failed write never leaves a record pointing at a deleted upload.
  dropped.forEach((d) => d.submissions.forEach((s) => s.upload && removeUpload(s.upload.file)));
  return assignment;
}

// First open wins: startedAt is written only when it is unset. Returns the stored value.
export function startAssignment(userDir: string, assignmentId: string, nowIso: string): Promise<string> {
  return serialize(() => {
    if (sqliteStore()) {
      const startedAt = repo.setStartedAt(getDb(), userIdFromDir(userDir), assignmentId, nowIso);
      if (startedAt === null) throw new AssignmentError("assignment not found", 404);
      return startedAt;
    }
    const store = loadAssignments(userDir);
    const rec = store.assignments.find((r) => r.assignment.id === assignmentId);
    if (!rec) throw new AssignmentError("assignment not found", 404);
    if (!rec.assignment.startedAt) {
      rec.assignment.startedAt = nowIso;
      writeJsonAtomic(userFiles(userDir).assignments, store);
    }
    return rec.assignment.startedAt;
  });
}

// Resubmission is allowed: every submission is kept in history.
export function addSubmission(userDir: string, assignmentId: string, submission: Submission): Promise<Submission> {
  return serialize(() => {
    if (sqliteStore()) {
      const uid = userIdFromDir(userDir);
      inTransaction(() => {
        if (!repo.assignmentOwned(getDb(), uid, assignmentId)) throw new AssignmentError("assignment not found", 404);
        repo.insertSubmission(getDb(), uid, assignmentId, submission);
      });
      sweepUploads();
      return submission;
    }
    const store = loadAssignments(userDir);
    const rec = store.assignments.find((r) => r.assignment.id === assignmentId);
    if (!rec) throw new AssignmentError("assignment not found", 404);
    const kept = [...rec.submissions, submission];
    const dropped = kept.slice(0, Math.max(0, kept.length - MAX_SUBMISSIONS));
    rec.submissions = kept.slice(-MAX_SUBMISSIONS);
    writeJsonAtomic(userFiles(userDir).assignments, store);
    // Unlink only after the write succeeds (same order as the SQLite sweep).
    dropped.forEach((d) => d.upload && removeUpload(d.upload.file));
    return submission;
  });
}

// `input` comes from the request body, so its shape is checked here before anything is stored.
export function reviewSubmission(userDir: string, assignmentId: string, submissionId: string, input: unknown): Promise<Submission> {
  // SQLite: the read of the submission and the saved review share one transaction.
  return serialize(() => inTransaction(() => {
    const store = loadAssignments(userDir);
    const rec = store.assignments.find((r) => r.assignment.id === assignmentId);
    if (!rec) throw new AssignmentError("assignment not found", 404);
    const sub = rec.submissions.find((s) => s.id === submissionId);
    if (!sub) throw new AssignmentError("submission not found", 404);

    if (!isObj(input) || typeof input.overall !== "string" || !isObj(input.items)) {
      throw new AssignmentError("review must be { overall: string, items: object }", 422);
    }
    if (input.overall.length > OVERALL_MAX) throw new AssignmentError(`overall note must be at most ${OVERALL_MAX} characters`, 422);
    const itemNumbers = new Set(rec.assignment.items.map((i) => String(i.n)));
    const items: Record<string, string> = {};
    for (const [key, note] of Object.entries(input.items)) {
      if (!itemNumbers.has(key)) throw new AssignmentError(`item ${key} is not part of this assignment`, 422);
      if (typeof note !== "string" || note.length > ITEM_NOTE_MAX) throw new AssignmentError(`item ${key} note must be text of at most ${ITEM_NOTE_MAX} characters`, 422);
      items[key] = note;
    }

    sub.teacher = { reviewedAt: new Date().toISOString(), overall: input.overall, items };
    sub.status = "reviewed";
    if (sqliteStore()) repo.saveReview(getDb(), submissionId, sub.teacher);
    else writeJsonAtomic(userFiles(userDir).assignments, store);
    return sub;
  }));
}
