// PUT: a demo visitor saves lead fields after sign-up (kept for demo sessions that already exist). Body: any subset of the lead fields.
// Only demo accounts may write here; the lead row is found by demo user id and updated, or inserted once.
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { authErrorResponse, requireUser } from "@/lib/auth/guard";
import { getDb, sqliteStore } from "@/lib/db/connection";
import { findLeadByDemoUser, upsertLeadForDemoUser } from "@/lib/db/repositories/leads";
import { LeadError, validateLeadPatch } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  if (!auth.user.isDemo) return NextResponse.json({ error: "Only demo visitors can save these details here." }, { status: 403 });
  if (!sqliteStore()) return NextResponse.json({ error: "Lead capture is not available right now." }, { status: 503 });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be JSON.", fields: { body: "Send the answers as JSON." } }, { status: 422 });
  }
  let patch;
  try {
    patch = validateLeadPatch(raw);
  } catch (err) {
    if (err instanceof LeadError) return NextResponse.json({ error: "Please fix the highlighted fields.", fields: err.fields }, { status: 422 });
    throw err;
  }

  try {
    const db = getDb();
    // A first save must carry the name and email, because the row cannot exist without them.
    if (findLeadByDemoUser(db, auth.user.id) === null && (patch.name === undefined || patch.email === undefined)) {
      const fields: Record<string, string> = {};
      if (patch.name === undefined) fields.name = "Enter your name first.";
      if (patch.email === undefined) fields.email = "Enter your email first.";
      return NextResponse.json({ error: "Please fix the highlighted fields.", fields }, { status: 422 });
    }
    upsertLeadForDemoUser(db, auth.user.id, patch, randomUUID(), new Date().toISOString());
    return NextResponse.json({ ok: true, saved: Object.keys(patch) });
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
