// GET (admin) → { rules }. POST (admin) body = rule fields → 201 { rule }. Invalid fields → 422 { fields }. SQLite-only.
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { authErrorResponse, requireAdmin } from "@/lib/auth/guard";
import { getDb, sqliteStore } from "@/lib/db/connection";
import { insertRule, listRules, type RuleRecord } from "@/lib/db/repositories/notifications";
import { LeadError, validateRule } from "@/lib/leads";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_SQLITE = { error: "Automations need the SQLite store." };

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  if (!sqliteStore()) return NextResponse.json(NO_SQLITE, { status: 503 });
  return NextResponse.json({ rules: listRules(getDb()) });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  if (!sqliteStore()) return NextResponse.json(NO_SQLITE, { status: 503 });
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  try {
    const input = validateRule(read.body);
    const now = new Date().toISOString();
    const rule: RuleRecord = { id: randomUUID(), ...input, createdAt: now, updatedAt: now };
    insertRule(getDb(), rule);
    return NextResponse.json({ rule }, { status: 201 });
  } catch (err) {
    if (err instanceof LeadError) return NextResponse.json({ error: "invalid rule", fields: err.fields }, { status: 422 });
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
