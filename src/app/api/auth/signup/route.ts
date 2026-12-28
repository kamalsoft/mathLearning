// POST { name, email, password, profile } → 201 { user } and the session cookie. The first account is approved; others get 201 { pending: true } and no cookie.
import { NextResponse } from "next/server";
import { authErrorResponse } from "@/lib/auth/guard";
import { createSession, setSessionCookie } from "@/lib/auth/sessions";
import { signUp } from "@/lib/auth/userStore";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const body = read.body as Record<string, unknown> | null;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "body must be a JSON object" }, { status: 422 });
  }
  try {
    const user = await signUp({ name: body.name, email: body.email, password: body.password, profile: body.profile });
    // Pending accounts get no session: they sign in only after an admin approves them.
    if (user.status === "pending") return NextResponse.json({ user, pending: true, message: "Your account is waiting for admin approval." }, { status: 201 });
    const res = NextResponse.json({ user }, { status: 201 });
    setSessionCookie(res, await createSession(user.id));
    return res;
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
