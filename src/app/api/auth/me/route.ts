// GET → 200 { user } or 401. PATCH { name?, profile?, theme? } updates the caller's own name, profile and theme. Role cannot change here.
// Demo accounts may always set the theme; name and profile follow the demo settings section, as requireSection does.
import { NextResponse } from "next/server";
import { authErrorResponse, requireUser } from "@/lib/auth/guard";
import { updateUser } from "@/lib/auth/userStore";
import { demoItemShown, demoSectionOpen } from "@/lib/demoAccessStore";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ user: auth.user });
}

export async function PATCH(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const body = read.body as { name?: unknown; profile?: unknown; theme?: unknown } | null;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "body must be a JSON object" }, { status: 422 });
  }
  const profileEdit = body.name !== undefined || body.profile !== undefined;
  if (auth.user.isDemo && profileEdit && (!demoSectionOpen("settings") || !demoItemShown("settings", "account"))) {
    return NextResponse.json({ error: "Available after you sign up to the app", section: "settings" }, { status: 403 });
  }
  try {
    return NextResponse.json({ user: await updateUser(auth.user.id, { name: body.name, profile: body.profile, theme: body.theme }) });
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
