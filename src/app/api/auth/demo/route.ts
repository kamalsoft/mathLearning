// POST (no body) → 200 { user } and the session cookie for a new demo account, one per visitor. Old demo accounts are cleaned up here.
import { NextResponse } from "next/server";
import { authErrorResponse } from "@/lib/auth/guard";
import { createSession, setSessionCookie } from "@/lib/auth/sessions";
import { startDemoVisitor } from "@/lib/demoStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const user = await startDemoVisitor(new Date());
    const res = NextResponse.json({ user });
    setSessionCookie(res, await createSession(user.id));
    return res;
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
