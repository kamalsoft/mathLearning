// BUG-015: sign-in accepts paused and disabled accounts (200 + session cookie). Expected: 403, no cookie, a clear message.
import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join((await import("node:os")).tmpdir(), "bug003-"));
  return {
    ...actual, DATA_DIR: dir, UPLOADS_DIR: p.join(dir, "uploads"), USERS_FILE: p.join(dir, "users.json"),
    SESSIONS_FILE: p.join(dir, "sessions.json"), STATE_FILE: p.join(dir, "user-state.json"), ATTEMPTS_FILE: p.join(dir, "quiz-attempts.json"),
    SESSION_LOG_FILE: p.join(dir, "session-logs.json"), ASSIGNMENTS_FILE: p.join(dir, "assignments.json"), PATH_FILE: p.join(dir, "path.json"),
    MESSAGES_FILE: p.join(dir, "messages.json"), userDataDir: (id: string) => p.join(dir, "users", id),
  };
});

import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as signin } from "@/app/api/auth/signin/route";
import { updateUserByAdmin } from "@/lib/auth/userStore";

const PROFILE = { ageBand: "25-44", studyLevel: "professional", goal: "", dailyMinutes: 15, timezone: "Europe/London", reminders: false };
const PASSWORD = "correct-horse-1";
const json = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

let seq = 0;
async function learnerApprovedThen(status: "paused" | "disabled") {
  const n = ++seq;
  const admin = await (await signup(json("/api/auth/signup", { name: "Admin", email: `admin${n}@example.com`, password: PASSWORD, profile: PROFILE }))).json();
  const pending = await signup(json("/api/auth/signup", { name: "Learner", email: `learner${n}@example.com`, password: PASSWORD, profile: PROFILE }));
  const learnerId = ((await pending.json()) as { user: { id: string } }).user.id;
  await updateUserByAdmin(admin.user.id, learnerId, { status: "approved" });
  await updateUserByAdmin(admin.user.id, learnerId, { status });
  return signin(json("/api/auth/signin", { email: `learner${n}@example.com`, password: PASSWORD }));
}

describe("BUG-015 sign-in for paused and disabled accounts", () => {
  it("paused account: refused with 403, no session cookie", async () => {
    const res = await learnerApprovedThen("paused");
    expect(res.status).toBe(403);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("disabled account: refused with 403, no session cookie", async () => {
    const res = await learnerApprovedThen("disabled");
    expect(res.status).toBe(403);
    expect(res.headers.get("set-cookie")).toBeNull();
  });
});
