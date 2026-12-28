// GET → 200 { user } or 401. PATCH { name?, profile? } updates the caller's own name and profile. Role cannot change here.
import { NextResponse } from "next/server";
import { authErrorResponse, requireSection, requireUser } from "@/lib/auth/guard";
import { updateUser } from "@/lib/auth/userStore";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ user: auth.user });
}

export async function PATCH(request: Request) {
  const auth = await requireSection(request, "settings");
  if (auth instanceof NextResponse) return auth;
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const body = read.body as { name?: unknown; profile?: unknown } | null;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "body must be a JSON object" }, { status: 422 });
  }
  try {
    return NextResponse.json({ user: await updateUser(auth.user.id, { name: body.name, profile: body.profile }) });
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
