// POST: destroys the session named by the cookie and clears the cookie.
import { NextResponse } from "next/server";
import { clearSessionCookie, destroySession, readSessionToken } from "@/lib/auth/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const token = readSessionToken(request);
  if (token) await destroySession(token);
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
