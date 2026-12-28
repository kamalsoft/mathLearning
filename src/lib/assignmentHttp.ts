// Shared HTTP helpers for the assignment routes: error mapping, learner state loading, body parsing, public shapes.
import { NextResponse } from "next/server";
import { StateFileError } from "./atomicJson";
import { migrateState } from "./migrate";
import { readStoredState } from "./userDataStore";
import { initialState } from "./state";
import { validateLearnerState } from "./validateState";
import { AssignmentError, type Assignment, type Submission, type SubmittedAnswer } from "./assignmentTypes";
import type { LearnerState } from "@/core/types";

export const MAX_UPLOAD_REQUEST_BYTES = 6 * 1024 * 1024;
export const MAX_ANSWER_CHARS = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (id: string) => UUID.test(id);

// Maps known errors to JSON responses. Returns null for anything unexpected so the route rethrows it.
export function errorResponse(err: unknown): NextResponse | null {
  if (err instanceof AssignmentError) return NextResponse.json({ error: err.message }, { status: err.status });
  if (err instanceof StateFileError) return NextResponse.json({ error: "assignment file unreadable" }, { status: 500 });
  return null;
}

// Learner state for generation: missing state means a fresh learner; invalid data throws AssignmentError 422.
export function loadLearnerState(userDir: string, now: Date): LearnerState {
  const raw = readStoredState(userDir);
  if (raw === null) return initialState(now);
  const state = migrateState(raw);
  if (!state) throw new AssignmentError("learner state has an unknown schema", 422);
  const problem = validateLearnerState(state);
  if (problem) throw new AssignmentError(`learner state is invalid: ${problem}`, 422);
  return state;
}

// Parses the `answers` form field: an array of { n: integer, submitted: string }.
export function parseAnswers(raw: unknown): SubmittedAnswer[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try { list = JSON.parse(raw); } catch { throw new AssignmentError("answers must be a JSON array", 422); }
  }
  if (!Array.isArray(list)) throw new AssignmentError("answers must be a JSON array", 422);
  return list.map((a) => {
    const x = a as Partial<SubmittedAnswer> | null;
    if (typeof x !== "object" || x === null || !Number.isInteger(x.n) || typeof x.submitted !== "string" || x.submitted.length > MAX_ANSWER_CHARS) {
      throw new AssignmentError(`each answer needs an integer n and a submitted string of at most ${MAX_ANSWER_CHARS} characters`, 422);
    }
    return { n: x.n as number, submitted: x.submitted };
  });
}

// Learner-facing view of a submission: no owner id, no stored file name (replaced by a flag), no expected answers.
export function publicSubmission(s: Submission) {
  const { userId: _owner, perItem, ...rest } = s;
  const items = perItem.map(({ expected: _expected, ...item }) => item);
  // JSON records may omit durationSec; SQLite returns null. Same shape from both stores.
  const base = { ...rest, durationSec: s.durationSec ?? null, perItem: items };
  if (!s.upload) return { ...base, upload: null };
  const { file: _file, ...upload } = s.upload;
  return { ...base, upload: { ...upload, hasUpload: true as const } };
}

// Learner-facing view of an assignment: the answer key is never sent. Teachers use the /key route.
export function publicAssignment(a: Assignment) {
  // Tracking fields: JSON records may omit them; SQLite returns null. Both stores send null.
  return {
    ...a,
    templateId: a.templateId ?? null, periodKey: a.periodKey ?? null, tier: a.tier ?? null, startedAt: a.startedAt ?? null,
    items: a.items.map(({ answer: _answer, ...item }) => item),
  };
}
