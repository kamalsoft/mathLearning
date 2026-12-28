// POST → 200 { user } and the session cookie for a new demo account, one per visitor. Old demo accounts are cleaned up here.
// Optional JSON body: a demo lead { name, email, phone?, willingness, marketingConsent }, validated first and saved against the new account.
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { authErrorResponse } from "@/lib/auth/guard";
import { createSession, setSessionCookie } from "@/lib/auth/sessions";
import { startDemoVisitor } from "@/lib/demoStore";
import { getDb, sqliteStore } from "@/lib/db/connection";
import { insertLead } from "@/lib/db/repositories/leads";
import { LeadError, validateLead, type LeadInput } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request?: Request) {
  // Validate before any account is created, so a bad body leaves no trace. A missing request is treated as no body.
  const text = request ? await request.text() : "";
  let lead: LeadInput | null = null;
  if (text.trim() !== "") {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return NextResponse.json({ error: "Request body must be JSON.", fields: { body: "Send the form as JSON." } }, { status: 422 });
    }
    try {
      lead = validateLead(raw);
    } catch (err) {
      if (err instanceof LeadError) return NextResponse.json({ error: "Please fix the highlighted fields.", fields: err.fields }, { status: 422 });
      throw err;
    }
    // Leads live in SQLite only (migration 009); refuse before creating the demo account.
    if (!sqliteStore()) return NextResponse.json({ error: "Lead capture is not available right now." }, { status: 503 });
  }
  try {
    const user = await startDemoVisitor(new Date());
    if (lead) {
      insertLead(getDb(), {
        id: randomUUID(), name: lead.name, email: lead.email, phone: lead.phone, willingness: lead.willingness,
        marketingConsent: lead.marketingConsent, source: "demo", demoUserId: user.id, createdAt: new Date().toISOString(),
      });
    }
    const res = NextResponse.json({ user });
    setSessionCookie(res, await createSession(user.id));
    return res;
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
