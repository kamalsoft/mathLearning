// PKCE and the short-lived "mma_oauth" cookie: the state and code verifier, sealed with HMAC-SHA256.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { OAuthProvider } from "./oauthConfig";

export const OAUTH_COOKIE = "mma_oauth";
export const OAUTH_COOKIE_SECONDS = 10 * 60;
export const OAUTH_COOKIE_PATH = "/api/auth/oauth";

export interface OAuthAttempt { provider: OAuthProvider; state: string; verifier: string; exp: number }

// RFC 7636 S256: BASE64URL(SHA256(verifier)), no padding.
export const pkceChallenge = (verifier: string): string => createHash("sha256").update(verifier).digest("base64url");

const mac = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("base64url");

export function sealAttempt(attempt: OAuthAttempt, secret: string): string {
  const body = Buffer.from(JSON.stringify(attempt)).toString("base64url");
  return `${body}.${mac(body, secret)}`;
}

// Returns null for a missing, forged, malformed or expired cookie.
export function openAttempt(value: string | undefined, secret: string, now: number): OAuthAttempt | null {
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  if (dot < 1) return null;
  const body = value.slice(0, dot);
  if (!safeEqual(value.slice(dot + 1), mac(body, secret))) return null;
  let a: Partial<OAuthAttempt>;
  try {
    a = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<OAuthAttempt>;
  } catch {
    return null;
  }
  if (typeof a.state !== "string" || typeof a.verifier !== "string" || typeof a.exp !== "number" || (a.provider !== "google" && a.provider !== "github")) return null;
  return a.exp > now ? (a as OAuthAttempt) : null;
}

// Constant-time string compare. Different lengths are unequal without comparing bytes.
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
