// POST: records one graded Foundations check. Retries are allowed; once passed, the pass stays.
import { NextResponse } from "next/server";
import { StateFileError } from "@/lib/atomicJson";
import { migrateState } from "@/lib/migrate";
import { readJsonBody } from "@/lib/validateState";
import { requireSection } from "@/lib/auth/guard";
import { persistLearnerState, readStoredState } from "@/lib/userDataStore";
import { FOUNDATIONS_ITEMS, FOUNDATIONS_PASS } from "@/lib/sections";
import { StaleStateError, StoreValidationError } from "@/lib/db/errors";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await requireSection(request, "practice");
  if (auth instanceof NextResponse) return auth;
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const { correct, total } = (read.body ?? {}) as { correct?: unknown; total?: unknown };
  if (total !== FOUNDATIONS_ITEMS || !Number.isInteger(correct) || (correct as number) < 0 || (correct as number) > FOUNDATIONS_ITEMS) {
    return NextResponse.json({ error: `Send correct (0 to ${FOUNDATIONS_ITEMS}) and total ${FOUNDATIONS_ITEMS}` }, { status: 422 });
  }
  const passedNow = (correct as number) / FOUNDATIONS_ITEMS >= FOUNDATIONS_PASS;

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
    correct: correct as number,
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
