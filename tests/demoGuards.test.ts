// BUG-044 (demo not sequence-gated), BUG-041 (client fails closed), BUG-042 (expired demo refused), BUG-043 (practice cap).
import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, userDataDir } from "@/lib/apiPaths";
import { DEFAULT_DEMO_ITEMS, DEMO_PRACTICE_LIMIT, DEMO_PRACTICE_LIMIT_TEXT, demoItemsShown, demoSectionShown, type DemoAccessConfig } from "@/lib/demoAccess";
import { loadUsers } from "@/lib/auth/userStore";
import { createSession, SESSION_COOKIE } from "@/lib/auth/sessions";
import { requireUser } from "@/lib/auth/guard";
import { startDemoVisitor } from "@/lib/demoStore";
import { emptyProgress, orderFor } from "@/lib/skills";
import { GET as stateGet, PUT as statePut } from "@/app/api/state/route";
import { POST as reportPost } from "@/app/api/report/route";
import { reqJson } from "./support/accounts";

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "demo-guards-test-"));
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
    RULES_FILE: p.join(dir, "rules.json"),
    PATH_FILE: p.join(dir, "path.json"),
    MESSAGES_FILE: p.join(dir, "messages.json"),
    DEMO_ACCESS_FILE: p.join(dir, "demo-access.json"),
    userDataDir: (id: string) => p.join(dir, "users", id),
  };
});

beforeEach(() => {
  for (const f of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, f), { recursive: true, force: true });
});

const HOUR = 60 * 60 * 1000;

async function demoCookie(createdAt = new Date()): Promise<{ id: string; cookie: string }> {
  const user = await startDemoVisitor(createdAt);
  return { id: user.id, cookie: `${SESSION_COOKIE}=${await createSession(user.id)}` };
}

describe("BUG-044: demo is not gated by the stage sequence", () => {
  it("accepts a save that unlocks a skill whose predecessor is not mastered (the admin's ticks still apply)", async () => {
    const { cookie } = await demoCookie();
    const base = (await (await stateGet(reqJson("/api/state", "GET", undefined, cookie))).json()) as {
      unlocked: string[]; skills: Record<string, unknown>; updatedAt: string;
    };
    // Pick a locked skill and make its predecessor unmastered: the old mastery gate would refuse the unlock.
    const order = orderFor();
    const target = order.find((s) => !base.unlocked.includes(s))!;
    const prev = order[order.indexOf(target) - 1];
    const next = {
      ...base,
      updatedAt: new Date(Date.parse(base.updatedAt) + 1000).toISOString(),
      unlocked: [...base.unlocked, target],
      skills: { ...base.skills, [prev]: emptyProgress() },
    };
    const res = await statePut(reqJson("/api/state", "PUT", next, cookie));
    expect(res.status).toBe(200);
  });
});

describe("BUG-041: the client helpers fail closed when the demo config is not loaded", () => {
  it("shows no section and no item while the config is null (failed or still loading)", () => {
    for (const s of ["learn", "practice", "assignments", "report", "settings"] as const) {
      expect(demoSectionShown(null, s)).toBe(false);
      expect(demoItemsShown(null, s)).toEqual([]);
    }
  });

  it("shows only what the loaded config opens and ticks", () => {
    const config: DemoAccessConfig = {
      schemaVersion: 1,
      sections: { learn: true, practice: true, assignments: false, report: false, settings: false },
      items: { ...DEFAULT_DEMO_ITEMS, practice: ["x2"] },
    };
    expect(demoSectionShown(config, "practice")).toBe(true);
    expect(demoSectionShown(config, "assignments")).toBe(false);
    expect(demoItemsShown(config, "practice")).toEqual(["x2"]);
  });
});

describe("BUG-042: an expired demo session is refused and its data removed", () => {
  it("a 25-hour-old demo gets 401 with demoEnded, and its account, session and folder are gone", async () => {
    const { id, cookie } = await demoCookie(new Date(Date.now() - 25 * HOUR));
    expect(fs.existsSync(userDataDir(id))).toBe(true);

    const res = await stateGet(reqJson("/api/state", "GET", undefined, cookie));
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ demoEnded: true, error: "Your demo has ended. Start a new one." });
    expect(loadUsers().some((u) => u.id === id)).toBe(false);
    expect(fs.existsSync(userDataDir(id))).toBe(false);
    // A second request with the same cookie is refused too.
    expect((await requireUser(reqJson("/api/state", "GET", undefined, cookie))) instanceof Response).toBe(true);
  });
});

describe("BUG-043: demo practice cap", () => {
  it("returns 429 with the message after the limit, and not before", async () => {
    const { cookie } = await demoCookie();
    const drill = () => reportPost(reqJson("/api/report", "POST", { kind: "drill", entry: { skill: "x2", correct: true } }, cookie));
    for (let i = 0; i < DEMO_PRACTICE_LIMIT; i++) expect((await drill()).status).toBe(200);
    const refused = await drill();
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ error: DEMO_PRACTICE_LIMIT_TEXT, limit: DEMO_PRACTICE_LIMIT });
  });
});
