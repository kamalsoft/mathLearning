// POST { email, password } → 200 { user } and the session cookie. Failures always say "Email or password is incorrect."
import { NextResponse } from "next/server";
import { authErrorResponse } from "@/lib/auth/guard";
import { clearFailures, isRateLimited, recordFailure } from "@/lib/auth/rateLimit";
import { createSession, setSessionCookie } from "@/lib/auth/sessions";
import { dummyHash, verifyPassword } from "@/lib/auth/password";
import { effectiveStatus, isDemoEmail, findUserByEmail, recordSignIn } from "@/lib/auth/userStore";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const body = read.body as { email?: unknown; password?: unknown } | null;
  if (typeof body !== "object" || body === null || typeof body.email !== "string" || typeof body.password !== "string") {
    return NextResponse.json({ error: "email and password are required" }, { status: 422 });
  }
  const email = body.email.trim().toLowerCase();

  try {
    if (isRateLimited(email)) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });

    if (isDemoEmail(email)) return NextResponse.json({ error: "Use Try the demo" }, { status: 403 });
    const user = findUserByEmail(email);
    // Social-only accounts have no password to check: they sign in with the provider only.
    if (user?.socialOnly) return NextResponse.json({ error: "Sign in with Google or GitHub" }, { status: 403 });
    // Always run one scrypt verify, so an unknown email takes about as long as a known one.
    const ok = await verifyPassword(body.password, user?.passwordHash ?? (await dummyHash()));
    if (!user || !ok) {
      recordFailure(email);
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    // Approval is checked only after the password, so a pending or rejected account reveals nothing about the password.
    const status = effectiveStatus(user);
    if (status === "pending") return NextResponse.json({ error: "Your account is waiting for admin approval." }, { status: 403 });
    if (status === "rejected") return NextResponse.json({ error: "This account was not approved. Contact the administrator." }, { status: 403 });
    if (status === "paused") return NextResponse.json({ error: "This account is paused. Contact the administrator." }, { status: 403 });
    if (status === "disabled") return NextResponse.json({ error: "This account is disabled. Contact the administrator." }, { status: 403 });

    clearFailures(email);
    const res = NextResponse.json({ user: await recordSignIn(user.id) });
    setSessionCookie(res, await createSession(user.id));
    return res;
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
