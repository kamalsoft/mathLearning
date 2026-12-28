// GET: issues a new Foundations set (items without answers). POST: grades the submitted answers against that set and records the result.
// Retries are allowed (a new set each time); once passed, the pass stays. The client never sends a score.
import { NextResponse } from "next/server";
import { StateFileError } from "@/lib/atomicJson";
import { migrateState } from "@/lib/migrate";
import { readJsonBody } from "@/lib/validateState";
import { requireSection } from "@/lib/auth/guard";
import { persistLearnerState, readStoredState } from "@/lib/userDataStore";
import { FOUNDATIONS_ITEMS, FOUNDATIONS_PASS } from "@/lib/sections";
import { gradeSet, issueSet } from "@/lib/foundationsSets";
import { StaleStateError, StoreValidationError } from "@/lib/db/errors";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requireSection(request, "practice");
  if (auth instanceof NextResponse) return auth;
  const { setId, expiresAt, specs } = issueSet(auth.user.id);
  return NextResponse.json({ setId, expiresAt, items: specs.map((spec, i) => ({ id: i + 1, spec })) });
}

export async function POST(request: Request) {
  const auth = await requireSection(request, "practice");
  if (auth instanceof NextResponse) return auth;
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const { setId, answers } = (read.body ?? {}) as { setId?: unknown; answers?: unknown };
  if (typeof setId !== "string" || !Array.isArray(answers) || answers.length !== FOUNDATIONS_ITEMS || !answers.every((a) => typeof a === "string")) {
    return NextResponse.json({ error: `Send setId and ${FOUNDATIONS_ITEMS} answers (strings)` }, { status: 422 });
  }
  const graded = gradeSet(auth.user.id, setId, answers as string[]);
  if (!graded.ok) return NextResponse.json({ error: graded.error }, { status: graded.status });
  const correct = graded.correct;
  const passedNow = correct / FOUNDATIONS_ITEMS >= FOUNDATIONS_PASS;

  let raw: unknown;
  try {
    raw = readStoredState(auth.userDir);
  } catch (err) {
    if (err instanceof StateFileError) return NextResponse.json({ error: "state file unreadable" }, { status: 500 });
    throw err;
  }
  const state = raw ? migrateState(raw) : null;
  if (!state) return NextResponse.json({ error: "no state file" }, { status: 404 });

  const prev = state.sections?.foundationsCheck;
  const passed = prev?.passed === true || passedNow;
  const record = {
    correct,
    total: FOUNDATIONS_ITEMS,
    attempts: (prev?.attempts ?? 0) + 1,
    passed,
    passedAt: prev?.passedAt ?? (passedNow ? new Date().toISOString() : null),
  };
  // Keeps updatedAt, so this record never makes the learner's next save look stale.
  if (!auth.user.isDemo) {
    try {
      persistLearnerState(auth.userDir, { ...state, sections: { ...state.sections, foundationsCheck: record } });
    } catch (err) {
      if (err instanceof StaleStateError) return NextResponse.json({ error: err.message }, { status: 409 });
      if (err instanceof StoreValidationError) return NextResponse.json({ error: err.message }, { status: 422 });
      throw err;
    }
  }
  return NextResponse.json({ ...record, passedNow, saved: !auth.user.isDemo });
}
