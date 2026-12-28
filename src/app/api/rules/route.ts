import { NextResponse } from "next/server";
import { requireAdmin, requireUser } from "@/lib/auth/guard";
import { RulesError, validateRules } from "@/lib/rules";
import { loadRules, storeRules } from "@/lib/rulesStore";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";

// Any signed-in learner can read the level rules (the client gates the UI with them).
export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(loadRules());
  } catch {
    return NextResponse.json({ error: "rules file unreadable" }, { status: 500 });
  }
}

// Admin only. The whole rules object is validated before anything is written.
export async function PUT(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  try {
    const rules = validateRules(read.body);
    storeRules(rules, auth.user.id);
    return NextResponse.json({ ok: true, rules });
  } catch (err) {
    if (err instanceof RulesError) return NextResponse.json({ error: "invalid rules", fields: err.fields }, { status: 422 });
    throw err;
  }
}
