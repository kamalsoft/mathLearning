import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, RULES_FILE } from "@/lib/apiPaths";
import { DEFAULT_RULES, RulesError, validateRules } from "@/lib/rules";
import { loadRules } from "@/lib/rulesStore";
import { POST as signup } from "@/app/api/auth/signup/route";
import { approvePending } from "./support/accounts";
import { GET as getRules, PUT as putRules } from "@/app/api/rules/route";

// Route tests write to a throwaway directory, never to the real data/ folder.
vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "rules-test-"));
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
    userDataDir: (id: string) => p.join(dir, "users", id),
  };
});

const PROFILE = { ageBand: "25-44", studyLevel: "professional", goal: "", dailyMinutes: 15, timezone: "Europe/London", reminders: false };
const PASSWORD = "correct-horse-1";
const json = (url: string, method: string, body: unknown, cookie?: string) =>
  new Request(`http://localhost${url}`, {
    method, headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const cookieFrom = (res: Response) => `mma_session=${/mma_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")![1]}`;

beforeEach(() => {
  for (const f of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, f), { recursive: true, force: true });
});

describe("rules model", () => {
  it("defaults are today's behaviour: 90% over 20 drills, no mod-9 or open-error limits", () => {
    for (const s of DEFAULT_RULES.stages) {
      expect(s).toMatchObject({ masteryThreshold: 0.9, masteryWindow: 20, minAttemptsPerSkill: 20, modNineMinPercent: 0, maxOpenErrorTagsPerStage: 50 });
    }
    expect(validateRules(DEFAULT_RULES)).toEqual(DEFAULT_RULES);
  });

  it("validateRules rejects out-of-range values with field paths", () => {
    const raw = structuredClone(DEFAULT_RULES) as unknown as { stages: Record<string, number>[] };
    raw.stages[0].masteryThreshold = 0.3;
    raw.stages[2].masteryWindow = 60;
    raw.stages[4].maxOpenErrorTagsPerStage = -1;
    raw.stages[1].modNineMinPercent = 101;
    try {
      validateRules(raw);
      throw new Error("expected RulesError");
    } catch (err) {
      expect(err).toBeInstanceOf(RulesError);
      expect(Object.keys((err as RulesError).fields).sort()).toEqual([
        "stages[0].masteryThreshold", "stages[1].modNineMinPercent", "stages[2].masteryWindow", "stages[4].maxOpenErrorTagsPerStage",
      ]);
    }
  });

  it("validateRules rejects a wrong stage count and non-integers where whole numbers are required", () => {
    expect(() => validateRules({ schemaVersion: 1, stages: DEFAULT_RULES.stages.slice(0, 4) })).toThrow(RulesError);
    const raw = structuredClone(DEFAULT_RULES) as unknown as { stages: Record<string, number>[] };
    raw.stages[0].minAttemptsPerSkill = 2.5;
    expect(() => validateRules(raw)).toThrow(/minAttemptsPerSkill/);
  });

  it("loadRules falls back to defaults when no file exists", () => {
    expect(loadRules(path.join(DATA_DIR, "missing-rules.json"))).toEqual(DEFAULT_RULES);
  });
});

describe("/api/rules", () => {
  async function accounts() {
    const admin = await signup(json("/api/auth/signup", "POST", { name: "Admin", email: "admin@example.com", password: PASSWORD, profile: PROFILE }));
    const learnerRes = await signup(json("/api/auth/signup", "POST", { name: "Learner", email: "learner@example.com", password: PASSWORD, profile: PROFILE }));
    return { admin: cookieFrom(admin), learner: await approvePending(learnerRes, "learner@example.com", PASSWORD) };
  }

  it("GET needs a sign-in and returns defaults when no file exists", async () => {
    const { learner } = await accounts();
    expect((await getRules(json("/api/rules", "GET", undefined))).status).toBe(401);
    const res = await getRules(json("/api/rules", "GET", undefined, learner));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(DEFAULT_RULES);
  });

  it("PUT is admin only and writes the global file", async () => {
    const { admin, learner } = await accounts();
    const next = structuredClone(DEFAULT_RULES) as unknown as { stages: Record<string, number>[] };
    next.stages[0].masteryWindow = 30;
    expect((await putRules(json("/api/rules", "PUT", next, learner))).status).toBe(403);
    expect(fs.existsSync(RULES_FILE)).toBe(false);

    const res = await putRules(json("/api/rules", "PUT", next, admin));
    expect(res.status).toBe(200);
    expect(JSON.parse(fs.readFileSync(RULES_FILE, "utf8")).stages[0].masteryWindow).toBe(30);
    expect(loadRules(RULES_FILE).stages[0].masteryWindow).toBe(30);
  });

  it("PUT returns 422 with field paths for invalid rules and writes nothing", async () => {
    const { admin } = await accounts();
    const bad = structuredClone(DEFAULT_RULES) as unknown as { stages: Record<string, number>[] };
    bad.stages[3].masteryThreshold = 2;
    const res = await putRules(json("/api/rules", "PUT", bad, admin));
    expect(res.status).toBe(422);
    expect((await res.json()).fields).toHaveProperty("stages[3].masteryThreshold");
    expect(fs.existsSync(RULES_FILE)).toBe(false);
  });

  it("PUT rejects a body over 256 KB with 413", async () => {
    const { admin } = await accounts();
    const big = JSON.stringify({ ...DEFAULT_RULES, pad: "a".repeat(256 * 1024) });
    expect((await putRules(json("/api/rules", "PUT", big, admin))).status).toBe(413);
  });
});
