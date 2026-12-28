// POST → 200 { user } and the session cookie for a new demo account, one per visitor. Old demo accounts are cleaned up here.
// The body is a demo lead { name, email, phone?, willingness, marketingConsent } and is required: it is validated first,
// and the account is created only when it is complete. A missing or bad body leaves no trace.
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { authErrorResponse } from "@/lib/auth/guard";
import { createSession, setSessionCookie } from "@/lib/auth/sessions";
import { startDemoVisitor } from "@/lib/demoStore";
import { getDb, sqliteStore } from "@/lib/db/connection";
import { insertLead } from "@/lib/db/repositories/leads";
import { LeadError, validateLead } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request?: Request) {
  const text = request ? await request.text() : "";
  if (text.trim() === "") {
    return NextResponse.json({ error: "Please fix the highlighted fields.", fields: { body: "Enter your details to start the demo." } }, { status: 422 });
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Request body must be JSON.", fields: { body: "Send the form as JSON." } }, { status: 422 });
  }
  let lead;
  try {
    lead = validateLead(raw);
  } catch (err) {
    if (err instanceof LeadError) return NextResponse.json({ error: "Please fix the highlighted fields.", fields: err.fields }, { status: 422 });
    throw err;
  }
  // Leads live in SQLite only (migration 009); refuse before creating the demo account.
  if (!sqliteStore()) return NextResponse.json({ error: "Lead capture is not available right now." }, { status: 503 });
  try {
    // The lead row is written in the same transaction as the user row (see createDemoUser), so the name and the lead cannot diverge.
    const user = await startDemoVisitor(new Date(), lead.name, (demoUserId) => insertLead(getDb(), {
      id: randomUUID(), name: lead.name, email: lead.email, phone: lead.phone, willingness: lead.willingness,
      marketingConsent: lead.marketingConsent, source: "demo", demoUserId, createdAt: new Date().toISOString(),
    }));
    const res = NextResponse.json({ user });
    setSessionCookie(res, await createSession(user.id));
    return res;
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
