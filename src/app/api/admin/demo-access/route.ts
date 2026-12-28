// GET (admin) → the demo section switches. PUT (admin) validates the whole object, then writes it atomically.
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { DemoAccessError, validateDemoAccess } from "@/lib/demoAccess";
import { loadDemoAccess, storeDemoAccess } from "@/lib/demoAccessStore";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(loadDemoAccess());
  } catch {
    return NextResponse.json({ error: "demo access file unreadable" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  try {
    const config = validateDemoAccess(read.body);
    storeDemoAccess(config);
    return NextResponse.json({ ok: true, demoAccess: config });
  } catch (err) {
    if (err instanceof DemoAccessError) return NextResponse.json({ error: "invalid demo access", fields: err.fields }, { status: 422 });
    throw err;
  }
}
