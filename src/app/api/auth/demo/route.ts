// POST (no body) → 200 { user } and the session cookie for the shared demo account. Its data is reset to the seed on every call.
import { NextResponse } from "next/server";
import { authErrorResponse } from "@/lib/auth/guard";
import { createSession, setSessionCookie } from "@/lib/auth/sessions";
import { ensureDemoUser } from "@/lib/auth/userStore";
import { userDataDir } from "@/lib/apiPaths";
import { resetDemoData } from "@/lib/demoStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const user = await ensureDemoUser();
    resetDemoData(userDataDir(user.id), new Date());
    const res = NextResponse.json({ user });
    setSessionCookie(res, await createSession(user.id));
    return res;
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
