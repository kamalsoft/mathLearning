// OAuth app settings come only from environment variables, so the project owner changes them without code changes.
// A provider is enabled only when both its client id and secret are set. Secrets never leave the server.
export type OAuthProvider = "google" | "github";
export const OAUTH_PROVIDERS: readonly OAuthProvider[] = ["google", "github"];
export const isOAuthProvider = (v: string): v is OAuthProvider => (OAUTH_PROVIDERS as readonly string[]).includes(v);

const env = (name: string): string => (process.env[name] ?? "").trim();

export function providerConfig(provider: OAuthProvider): { clientId: string; clientSecret: string } | null {
  const key = provider.toUpperCase();
  const clientId = env(`OAUTH_${key}_CLIENT_ID`);
  const clientSecret = env(`OAUTH_${key}_CLIENT_SECRET`);
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export const providerStatus = (): Record<OAuthProvider, boolean> => ({
  google: providerConfig("google") !== null,
  github: providerConfig("github") !== null,
});

export const appBaseUrl = (): string => (env("APP_BASE_URL") || "http://localhost:3000").replace(/\/+$/, "");
export const redirectUri = (provider: OAuthProvider): string => `${appBaseUrl()}/api/auth/oauth/${provider}/callback`;

// HMAC key for the state cookie. Without it the start route refuses (503) rather than sign anything with a guessable key.
export const stateSecret = (): string | null => env("OAUTH_STATE_SECRET") || null;
