// GET / PUT (admin) the global learning path. PUT validates the whole object before writing it.
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { validatePath } from "@/lib/path";
import { loadPath, storePath } from "@/lib/pathStore";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(loadPath());
  } catch {
    return NextResponse.json({ error: "path file unreadable" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const result = validatePath(read.body);
  if (!result.ok) return NextResponse.json({ error: "invalid path", fields: result.fields }, { status: 422 });
  storePath(result.value);
  return NextResponse.json({ ok: true, path: result.value });
}
