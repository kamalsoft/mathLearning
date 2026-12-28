// GET (admin): one learner's section statuses. POST (admin): opens the next section for that learner and records who did it.
import { NextResponse } from "next/server";
import { authErrorResponse, requireAdmin } from "@/lib/auth/guard";
import { findUserById, toPublic } from "@/lib/auth/userStore";
import { userDataDir } from "@/lib/apiPaths";
import { migrateState } from "@/lib/migrate";
import { loadRules } from "@/lib/rulesStore";
import { loadPath } from "@/lib/pathStore";
import { persistLearnerState, readStoredState } from "@/lib/userDataStore";
import { readJsonBody } from "@/lib/validateState";
import { ERRORS_SECTION, sectionStatuses, type SectionOverride } from "@/lib/sections";
import { StaleStateError, StoreValidationError } from "@/lib/db/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOTE_MAX = 200;

async function loadLearner(request: Request, params: Promise<{ id: string }>) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return { res: auth as NextResponse };
  const { id } = await params;
  const user = UUID.test(id) ? findUserById(id) : undefined;
  if (!user) return { res: NextResponse.json({ error: "User not found" }, { status: 404 }) };
  const dir = userDataDir(user.id);
  const state = migrateState(readStoredState(dir));
  if (!state) return { res: NextResponse.json({ error: "no state file" }, { status: 404 }) };
  return { auth, user: toPublic(user), dir, state };
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await loadLearner(request, params);
    if ("res" in ctx) return ctx.res;
    return NextResponse.json({ sections: sectionStatuses(ctx.state, loadRules(), loadPath(), ctx.user.isDemo) });
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await loadLearner(request, params);
    if ("res" in ctx) return ctx.res;
    if (ctx.user.isDemo) return NextResponse.json({ error: "Demo accounts are not gated" }, { status: 422 });
    const read = await readJsonBody(request);
    if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
    const body = read.body as { section?: unknown; note?: unknown } | null;
    const section = body?.section;
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, NOTE_MAX) : "";
    if (!Number.isInteger(section) || (section as number) < 1 || (section as number) > ERRORS_SECTION) {
      return NextResponse.json({ error: `section must be a whole number from 1 to ${ERRORS_SECTION}` }, { status: 422 });
    }
    const existing = ctx.state.sections?.overrides ?? [];
    if (existing.some((o) => o.section === section)) return NextResponse.json({ ok: true, alreadyOpen: true });
    const override: SectionOverride = { section: section as number, by: ctx.auth.user.id, at: new Date().toISOString(), note };
    // Keeps the learner's updatedAt, so the learner's next save is not refused as stale.
    const sections = { ...ctx.state.sections, overrides: [...existing, override] };
    try {
      persistLearnerState(ctx.dir, { ...ctx.state, sections });
    } catch (err) {
      if (err instanceof StaleStateError) return NextResponse.json({ error: err.message }, { status: 409 });
      if (err instanceof StoreValidationError) return NextResponse.json({ error: err.message }, { status: 422 });
      throw err;
    }
    return NextResponse.json({ ok: true, override });
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
