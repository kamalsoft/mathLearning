// PATCH (admin) /api/admin/automations/:id body = any rule fields → { rule }. The merged rule must validate (422 { fields }).
// Unknown or malformed id → 404. SQLite-only.
import { NextResponse } from "next/server";
import { authErrorResponse, requireAdmin } from "@/lib/auth/guard";
import { getDb, sqliteStore } from "@/lib/db/connection";
import { findRule, updateRule, type RulePatch } from "@/lib/db/repositories/notifications";
import { LeadError, validateRule } from "@/lib/leads";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATCH_KEYS = ["name", "trigger", "audience", "delayMinutes", "title", "body", "enabled"] as const;

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Rule not found" }, { status: 404 });
  if (!sqliteStore()) return NextResponse.json({ error: "Automations need the SQLite store." }, { status: 503 });
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  if (typeof read.body !== "object" || read.body === null || Array.isArray(read.body)) {
    return NextResponse.json({ error: "body must be a JSON object" }, { status: 422 });
  }
  const db = getDb();
  try {
    const current = findRule(db, id);
    if (!current) return NextResponse.json({ error: "Rule not found" }, { status: 404 });
    // Keep only known keys, then validate the whole rule so the stored row always satisfies the same rules as create.
    const given = read.body as Record<string, unknown>;
    const patch: Record<string, unknown> = {};
    for (const k of PATCH_KEYS) if (given[k] !== undefined) patch[k] = given[k];
    const { id: _id, createdAt: _c, updatedAt: _u, ...stored } = current;
    const merged = validateRule({ ...stored, ...patch });
    const now = new Date().toISOString();
    updateRule(db, id, merged as RulePatch, now);
    return NextResponse.json({ rule: findRule(db, id) });
  } catch (err) {
    if (err instanceof LeadError) return NextResponse.json({ error: "invalid rule", fields: err.fields }, { status: 422 });
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
