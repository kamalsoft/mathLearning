// Provider endpoints: authorise URL, token exchange and profile lookup. Uses the global fetch only (no SDK).
import { providerConfig, redirectUri, type OAuthProvider } from "./oauthConfig";

export class OAuthProfileError extends Error {
  constructor(public readonly code: "unverified" | "failed") {
    super(code);
    this.name = "OAuthProfileError";
  }
}

export interface ProviderProfile { providerUserId: string; email: string; name: string }

const USER_AGENT = "mental-math-atelier";

export function authorizeUrl(provider: OAuthProvider, state: string, challenge: string): string {
  const cfg = providerConfig(provider);
  const params = new URLSearchParams({
    client_id: cfg?.clientId ?? "",
    redirect_uri: redirectUri(provider),
    response_type: "code",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  if (provider === "google") {
    params.set("scope", "openid email profile");
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  }
  params.set("scope", "read:user user:email");
  return `https://github.com/login/oauth/authorize?${params}`;
}

export async function exchangeCode(provider: OAuthProvider, code: string, verifier: string): Promise<string> {
  const cfg = providerConfig(provider);
  if (!cfg) throw new OAuthProfileError("failed");
  const body = new URLSearchParams({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    code,
    code_verifier: verifier,
    grant_type: "authorization_code",
    redirect_uri: redirectUri(provider),
  });
  const url = provider === "google" ? "https://oauth2.googleapis.com/token" : "https://github.com/login/oauth/access_token";
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body });
  const json = (await res.json().catch(() => null)) as { access_token?: unknown } | null;
  if (!res.ok || typeof json?.access_token !== "string") throw new OAuthProfileError("failed");
  return json.access_token;
}

async function getJson(url: string, token: string): Promise<unknown> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: "application/json", "user-agent": USER_AGENT } });
  if (!res.ok) throw new OAuthProfileError("failed");
  return res.json();
}

const cleanName = (v: unknown, fallback: string) => (typeof v === "string" && v.trim() ? v.trim() : fallback).slice(0, 80);

export async function fetchProfile(provider: OAuthProvider, token: string): Promise<ProviderProfile> {
  if (provider === "google") {
    const u = (await getJson("https://openidconnect.googleapis.com/v1/userinfo", token)) as { sub?: unknown; email?: unknown; email_verified?: unknown; name?: unknown };
    if (typeof u.sub !== "string" || typeof u.email !== "string") throw new OAuthProfileError("failed");
    if (u.email_verified !== true) throw new OAuthProfileError("unverified");
    return { providerUserId: u.sub, email: u.email.trim().toLowerCase(), name: cleanName(u.name, u.email.split("@")[0]) };
  }
  const user = (await getJson("https://api.github.com/user", token)) as { id?: unknown; login?: unknown; name?: unknown };
  if (typeof user.id !== "number" && typeof user.id !== "string") throw new OAuthProfileError("failed");
  const emails = (await getJson("https://api.github.com/user/emails", token)) as { email?: unknown; primary?: unknown; verified?: unknown }[];
  const primary = Array.isArray(emails) ? emails.find((e) => e.primary === true && e.verified === true && typeof e.email === "string") : undefined;
  if (!primary || typeof primary.email !== "string") throw new OAuthProfileError("unverified");
  return { providerUserId: String(user.id), email: primary.email.trim().toLowerCase(), name: cleanName(user.name ?? user.login, primary.email.split("@")[0]) };
}

