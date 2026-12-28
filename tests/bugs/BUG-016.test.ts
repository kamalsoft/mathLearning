// BUG-016: the OAuth callback signs in paused and disabled accounts (session cookie set, redirect to "/" with no error).
// Expected: no session cookie and a redirect to "/?auth_error=...".
import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join((await import("node:os")).tmpdir(), "bug004-"));
  return {
    ...actual, DATA_DIR: dir, UPLOADS_DIR: p.join(dir, "uploads"), USERS_FILE: p.join(dir, "users.json"),
    SESSIONS_FILE: p.join(dir, "sessions.json"), STATE_FILE: p.join(dir, "user-state.json"), ATTEMPTS_FILE: p.join(dir, "quiz-attempts.json"),
    SESSION_LOG_FILE: p.join(dir, "session-logs.json"), ASSIGNMENTS_FILE: p.join(dir, "assignments.json"), PATH_FILE: p.join(dir, "path.json"),
    MESSAGES_FILE: p.join(dir, "messages.json"), userDataDir: (id: string) => p.join(dir, "users", id),
  };
});
// Network calls to the provider are stubbed; everything else in the callback runs for real.
vi.mock("@/lib/auth/oauthProviders", () => {
  class OAuthProfileError extends Error { constructor(public code: string) { super(code); } }
  return {
    OAuthProfileError,
    exchangeCode: vi.fn(async () => "token"),
    fetchProfile: vi.fn(async () => ({ providerUserId: "google-sub-1", email: "social@example.com", name: "Social Learner" })),
    authorizeUrl: vi.fn(),
  };
});

import { GET as callback } from "@/app/api/auth/oauth/[provider]/callback/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { sealAttempt } from "@/lib/auth/oauthState";
import { signInWithIdentity, updateUserByAdmin } from "@/lib/auth/userStore";

const PROFILE = { ageBand: "25-44", studyLevel: "professional", goal: "", dailyMinutes: 15, timezone: "Europe/London", reminders: false };
const SECRET = "bug004-test-secret";

beforeEach(() => {
  process.env.OAUTH_GOOGLE_CLIENT_ID = "client-id";
  process.env.OAUTH_GOOGLE_CLIENT_SECRET = "client-secret";
  process.env.OAUTH_STATE_SECRET = SECRET;
  process.env.APP_BASE_URL = "http://localhost:3000";
});

async function socialLearnerWithStatus(status: "paused" | "disabled") {
  const adminRes = await signup(new Request("http://localhost/api/auth/signup", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Admin", email: "admin@example.com", password: "correct-horse-1", profile: PROFILE }),
  }));
  const adminId = ((await adminRes.json()) as { user: { id: string } }).user.id;
  const { user } = await signInWithIdentity({ provider: "google", providerUserId: "google-sub-1", email: "social@example.com", name: "Social Learner" }) as { user: { id: string } };
  await updateUserByAdmin(adminId, user.id, { status: "approved" });
  await updateUserByAdmin(adminId, user.id, { status });
}

const cookie = `mma_oauth=${sealAttempt({ provider: "google", state: "st-1", verifier: "v-1", exp: Date.now() + 60_000 }, SECRET)}`;
const callbackReq = () => new Request("http://localhost/api/auth/oauth/google/callback?code=abc&state=st-1", { headers: { cookie } });

describe("BUG-016 OAuth callback for paused and disabled accounts", () => {
  it("paused social account: no session cookie, redirected with an auth_error", async () => {
    await socialLearnerWithStatus("paused");
    const res = await callback(callbackReq(), { params: Promise.resolve({ provider: "google" }) });
    expect(res.headers.get("set-cookie") ?? "").not.toMatch(/mma_session=[^;]/);
    expect(res.headers.get("location")).toMatch(/auth_error=/);
  });
});
