// GET → 302 to the provider's authorise page. Sets the short-lived "mma_oauth" cookie with state and PKCE verifier.
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { isOAuthProvider, providerConfig, stateSecret } from "@/lib/auth/oauthConfig";
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH, OAUTH_COOKIE_SECONDS, pkceChallenge, sealAttempt } from "@/lib/auth/oauthState";
import { authorizeUrl } from "@/lib/auth/oauthProviders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (!isOAuthProvider(provider)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const secret = stateSecret();
  if (!providerConfig(provider) || !secret) return NextResponse.json({ error: "This sign-in is not set up yet" }, { status: 503 });

  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const res = NextResponse.redirect(authorizeUrl(provider, state, pkceChallenge(verifier)));
  res.cookies.set(OAUTH_COOKIE, sealAttempt({ provider, state, verifier, exp: Date.now() + OAUTH_COOKIE_SECONDS * 1000 }, secret), {
    httpOnly: true, sameSite: "lax", path: OAUTH_COOKIE_PATH, secure: process.env.NODE_ENV === "production", maxAge: OAUTH_COOKIE_SECONDS,
  });
  return res;
}
