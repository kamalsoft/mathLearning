// POST (admin): plans every enabled manual rule, then delivers what is due. Returns { planned, sent, failed }.
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { getDb, sqliteStore } from "@/lib/db/connection";
import { listRules } from "@/lib/db/repositories/notifications";
import { deliverDue, planRule } from "@/lib/notificationWorker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  if (!sqliteStore()) return NextResponse.json({ error: "Automations need the SQLite store (MMA_STORE=sqlite)" }, { status: 409 });
  const db = getDb();
  const now = new Date();
  let planned = 0;
  for (const rule of listRules(db)) {
    if (rule.enabled && rule.trigger === "manual") planned += planRule(db, rule, now);
  }
  const delivered = await deliverDue(now, auth.user.id, db);
  return NextResponse.json({ planned, ...delivered });
}
