// GET ?code&state → verifies state, exchanges the code, signs in or creates the account, then redirects to "/".
// Failures redirect to "/?auth_error=<code>" with no details in the URL.
import { NextResponse } from "next/server";
import { appBaseUrl, isOAuthProvider, providerConfig, stateSecret } from "@/lib/auth/oauthConfig";
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH, openAttempt, safeEqual } from "@/lib/auth/oauthState";
import { exchangeCode, fetchProfile, OAuthProfileError } from "@/lib/auth/oauthProviders";
import { createSession, setSessionCookie } from "@/lib/auth/sessions";
import { effectiveStatus, recordSignIn, signInWithIdentity } from "@/lib/auth/userStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (!isOAuthProvider(provider)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const fail = (code: string) => {
    const res = NextResponse.redirect(new URL(`/?auth_error=${code}`, appBaseUrl()));
    res.cookies.set(OAUTH_COOKIE, "", { httpOnly: true, sameSite: "lax", path: OAUTH_COOKIE_PATH, maxAge: 0 });
    return res;
  };

  const url = new URL(request.url);
  const secret = stateSecret();
  const cookieValue = request.headers.get("cookie")?.split(";").map((p) => p.trim()).find((p) => p.startsWith(`${OAUTH_COOKIE}=`))?.slice(OAUTH_COOKIE.length + 1);
  const attempt = secret ? openAttempt(cookieValue, secret, Date.now()) : null;
  if (!providerConfig(provider) || !attempt || attempt.provider !== provider) return fail("state");
  if (url.searchParams.has("error")) return fail("denied");
  const code = url.searchParams.get("code");
  if (!code || !safeEqual(url.searchParams.get("state") ?? "", attempt.state)) return fail("state");

  try {
    const token = await exchangeCode(provider, code, attempt.verifier);
    const profile = await fetchProfile(provider, token);
    const result = await signInWithIdentity({ provider, providerUserId: profile.providerUserId, email: profile.email, name: profile.name });
    if ("blocked" in result) return fail(result.reason === "email_in_use" ? "email_in_use" : "demo");
    const status = effectiveStatus(result.user);
    if (status === "pending") return fail("pending");
    if (status === "rejected") return fail("rejected");
    if (status === "paused") return fail("paused");
    if (status === "disabled") return fail("disabled");

    const res = NextResponse.redirect(new URL("/", appBaseUrl()));
    await recordSignIn(result.user.id);
    setSessionCookie(res, await createSession(result.user.id));
    res.cookies.set(OAUTH_COOKIE, "", { httpOnly: true, sameSite: "lax", path: OAUTH_COOKIE_PATH, maxAge: 0 });
    return res;
  } catch (err) {
    if (err instanceof OAuthProfileError && err.code === "unverified") return fail("unverified");
    console.error("OAuth sign-in failed", provider, err instanceof Error ? err.name : "unknown");
    return fail("failed");
  }
}
