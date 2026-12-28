import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/apiPaths";
import { providerStatus } from "@/lib/auth/oauthConfig";
import { pkceChallenge } from "@/lib/auth/oauthState";
import { GET as start } from "@/app/api/auth/oauth/[provider]/start/route";
import { GET as callback } from "@/app/api/auth/oauth/[provider]/callback/route";
import { POST as signin } from "@/app/api/auth/signin/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as me } from "@/app/api/auth/me/route";
import { listPublicUsers, type User } from "@/lib/auth/userStore";
import * as repo from "@/lib/db/repositories/users";
import { openTempDb } from "./support/tempDb";
import { PASSWORD, PROFILE, params } from "./support/accounts";

// Account files live in a throwaway directory per run; nothing here touches data/.
vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "oauth-test-"));
  return {
    ...actual,
    DATA_DIR: dir,
    UPLOADS_DIR: p.join(dir, "uploads"),
    USERS_FILE: p.join(dir, "users.json"),
    SESSIONS_FILE: p.join(dir, "sessions.json"),
    STATE_FILE: p.join(dir, "user-state.json"),
    ATTEMPTS_FILE: p.join(dir, "quiz-attempts.json"),
    SESSION_LOG_FILE: p.join(dir, "session-logs.json"),
    ASSIGNMENTS_FILE: p.join(dir, "assignments.json"),
    PATH_FILE: p.join(dir, "path.json"),
    MESSAGES_FILE: p.join(dir, "messages.json"),
    userDataDir: (id: string) => p.join(dir, "users", id),
  };
});

const ENV = {
  OAUTH_GOOGLE_CLIENT_ID: "google-id",
  OAUTH_GOOGLE_CLIENT_SECRET: "google-secret",
  OAUTH_GITHUB_CLIENT_ID: "github-id",
  OAUTH_GITHUB_CLIENT_SECRET: "github-secret",
  OAUTH_STATE_SECRET: "test-state-secret",
  APP_BASE_URL: "http://localhost:3000",
};
const KEYS = Object.keys(ENV);
const saved: Record<string, string | undefined> = {};

// Fake provider HTTP: token exchange plus profile endpoints.
type Profile = Record<string, unknown>;
function mockProviders(opts: { google?: Profile; githubUser?: Profile; githubEmails?: Profile[] }) {
  const fake = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (url.includes("/token") || url.includes("access_token")) return json({ access_token: "tok" });
    if (url.includes("openidconnect.googleapis.com")) return json(opts.google ?? {});
    if (url.endsWith("/user/emails")) return json(opts.githubEmails ?? []);
    if (url.endsWith("api.github.com/user")) return json(opts.githubUser ?? {});
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fake);
  return fake;
}

const VERIFIED_GOOGLE = { sub: "g-100", email: "Ann@Example.com", email_verified: true, name: "Ann Lee" };

// Runs the start route and returns the state and cookie it issued.
async function startFlow(provider: "google" | "github") {
  const res = await start(new Request(`http://localhost:3000/api/auth/oauth/${provider}/start`), params({ provider }));
  const location = new URL(res.headers.get("location") ?? "");
  const cookie = /mma_oauth=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[0] ?? "";
  return { location, state: location.searchParams.get("state") ?? "", cookie };
}

async function runCallback(provider: "google" | "github", state: string, cookie: string, code = "auth-code") {
  const url = `http://localhost:3000/api/auth/oauth/${provider}/callback?code=${code}&state=${encodeURIComponent(state)}`;
  return callback(new Request(url, { headers: { cookie } }), params({ provider }));
}

beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k];
  Object.assign(process.env, ENV);
  // Fresh account store for every test.
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
});

afterEach(() => {
  for (const k of KEYS) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  vi.unstubAllGlobals();
});

describe("OAuth config", () => {
  it("enables a provider only when both its id and secret are set", () => {
    delete process.env.OAUTH_GITHUB_CLIENT_SECRET;
    expect(providerStatus()).toEqual({ google: true, github: false });
    process.env.OAUTH_GITHUB_CLIENT_SECRET = "s";
    expect(providerStatus()).toEqual({ google: true, github: true });
    delete process.env.OAUTH_GOOGLE_CLIENT_ID;
    expect(providerStatus().google).toBe(false);
  });

  it("refuses to start without a state secret", async () => {
    delete process.env.OAUTH_STATE_SECRET;
    const res = await start(new Request("http://localhost:3000/api/auth/oauth/google/start"), params({ provider: "google" }));
    expect(res.status).toBe(503);
  });
});

describe("PKCE and state", () => {
  it("builds the S256 challenge (RFC 7636 example vector)", () => {
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("rejects a callback whose state does not match the cookie", async () => {
    mockProviders({ google: VERIFIED_GOOGLE });
    const { cookie } = await startFlow("google");
    const res = await runCallback("google", "not-the-state", cookie);
    expect(res.headers.get("location")).toContain("/?auth_error=state");
    expect(res.headers.get("set-cookie") ?? "").not.toMatch(/mma_session=[^;]/);
    expect(listPublicUsers()).toHaveLength(0);
  });
});

describe("account rules", () => {
  it("creates a pending social user with no usable password, and refuses email sign-in", async () => {
    // A first admin already exists, so the social user is a learner awaiting approval.
    await signup(new Request("http://localhost:3000/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Admin", email: "admin@example.com", password: PASSWORD, profile: PROFILE }) }));
    mockProviders({ google: VERIFIED_GOOGLE });
    const { state, cookie } = await startFlow("google");
    const res = await runCallback("google", state, cookie);

    expect(res.headers.get("location")).toContain("/?auth_error=pending");
    expect(res.headers.get("set-cookie") ?? "").not.toMatch(/mma_session=[^;]/);
    const ann = listPublicUsers().find((u) => u.email === "ann@example.com");
    expect(ann).toMatchObject({ role: "learner", status: "pending" });

    const attempt = await signin(new Request("http://localhost:3000/api/auth/signin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "ann@example.com", password: PASSWORD }) }));
    expect(attempt.status).toBe(403);
    expect(await attempt.json()).toEqual({ error: "Sign in with Google or GitHub" });
  });

  it("makes the first ever social user the approved admin with a session", async () => {
    mockProviders({ google: VERIFIED_GOOGLE });
    const { state, cookie } = await startFlow("google");
    const res = await runCallback("google", state, cookie);

    expect(res.headers.get("location")).toBe("http://localhost:3000/");
    const session = /mma_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")?.[0];
    expect(session).toBeTruthy();
    const who = await me(new Request("http://localhost:3000/api/auth/me", { headers: { cookie: session! } }));
    expect(await who.json()).toMatchObject({ user: { email: "ann@example.com", role: "admin", status: "approved" } });
  });

  it("never links a provider email to an existing account: sign-in is refused and nothing changes", async () => {
    await signup(new Request("http://localhost:3000/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Ann", email: "ann@example.com", password: PASSWORD, profile: PROFILE }) }));
    const before = listPublicUsers();
    mockProviders({ google: VERIFIED_GOOGLE });
    const { state, cookie } = await startFlow("google");
    const res = await runCallback("google", state, cookie);

    expect(res.headers.get("set-cookie") ?? "").not.toMatch(/mma_session=/);
    expect(res.headers.get("location") ?? "").toMatch(/auth_error=email_in_use/);
    expect(listPublicUsers()).toEqual(before);
  });

  it("rejects an unverified provider email and creates nothing", async () => {
    mockProviders({ google: { ...VERIFIED_GOOGLE, email_verified: false } });
    const { state, cookie } = await startFlow("google");
    const res = await runCallback("google", state, cookie);
    expect(res.headers.get("location")).toContain("/?auth_error=unverified");
    expect(listPublicUsers()).toHaveLength(0);
  });

  it("rejects the demo email domain", async () => {
    mockProviders({ google: { ...VERIFIED_GOOGLE, email: "demo-abc@demo.mental-math.local" } });
    const { state, cookie } = await startFlow("google");
    const res = await runCallback("google", state, cookie);
    expect(res.headers.get("location")).toContain("/?auth_error=demo");
    expect(listPublicUsers()).toHaveLength(0);
  });

  it("uses the primary verified GitHub email", async () => {
    mockProviders({
      githubUser: { id: 42, login: "ann-gh", name: null },
      githubEmails: [
        { email: "other@example.org", primary: false, verified: true },
        { email: "ann@example.com", primary: true, verified: true },
      ],
    });
    const { state, cookie } = await startFlow("github");
    const res = await runCallback("github", state, cookie);
    expect(res.headers.get("set-cookie")).toMatch(/mma_session=/);
    expect(listPublicUsers()[0]).toMatchObject({ email: "ann@example.com", name: "ann-gh" });
  });
});

describe("SQLite identity storage", () => {
  it("looks up by identity and ignores a second link of the same identity", () => {
    const t = openTempDb();
    try {
      const base: Omit<User, "id" | "email"> = {
        name: "Ann", passwordHash: "x", role: "learner", profile: PROFILE as User["profile"], createdAt: new Date().toISOString(),
        status: "approved", group: null, lastSignInAt: null, socialOnly: true,
      };
      repo.insertUser(t.db, { ...base, id: "11111111-1111-4111-8111-111111111111", email: "ann@example.com" });
      repo.insertUser(t.db, { ...base, id: "22222222-2222-4222-8222-222222222222", email: "bob@example.com" });
      repo.insertIdentity(t.db, "google", "g-100", "11111111-1111-4111-8111-111111111111");
      repo.insertIdentity(t.db, "google", "g-100", "22222222-2222-4222-8222-222222222222"); // ignored: already linked

      const found = repo.findUserByIdentity(t.db, "google", "g-100");
      expect(found?.email).toBe("ann@example.com");
      expect(found?.socialOnly).toBe(true);
      expect(repo.findUserByIdentity(t.db, "github", "g-100")).toBeUndefined();
    } finally {
      t.close();
    }
  });
});
