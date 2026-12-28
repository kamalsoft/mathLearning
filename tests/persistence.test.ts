import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { initialState } from "@/lib/state";
import { emptyProgress } from "@/lib/skills";
import type { LearnerState } from "@/core/types";
import { writeJsonAtomic, readJson, StateFileError } from "@/lib/atomicJson";
import { migrateState } from "@/lib/migrate";
import { validateLearnerState, readJsonBody, MAX_BODY_BYTES } from "@/lib/validateState";
import { pickNewerState } from "@/components/StudioProvider";
import { DATA_DIR, STATE_FILE, SESSION_LOG_FILE } from "@/lib/apiPaths";
import { readAttempts } from "@/lib/userDataStore";
import { PUT, GET } from "@/app/api/state/route";
import { POST } from "@/app/api/report/route";

// Route tests write to a throwaway directory, never to the real data/ folder.
vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "persistence-test-"));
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

// Routes now require a signed-in user. This test user's data directory is the throwaway DATA_DIR.
vi.mock("@/lib/auth/guard", async () => {
  const { DATA_DIR } = await import("@/lib/apiPaths");
  const user = { id: "00000000-0000-4000-8000-000000000001", email: "test@example.com", name: "Test", role: "learner", profile: {}, createdAt: "2026-12-28T00:00:00.000Z" };
  return {
    requireUser: async () => ({ user, userDir: DATA_DIR }),
    requireSection: async () => ({ user, userDir: DATA_DIR }),
    requireAdmin: async () => ({ user, userDir: DATA_DIR }),
    authErrorResponse: () => null,
  };
});

const NOW = new Date("2026-12-28T10:00:00.000Z");
const valid = (): LearnerState => initialState(NOW);
const withSkill = (p: Record<string, unknown>): unknown => ({ ...valid(), unlocked: ["x2"], skills: { x2: { ...emptyProgress(), ...p } } });
const json = (body: unknown) => new Request("http://localhost/api/state", { method: "PUT", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });
const post = (body: string) => new Request("http://localhost/api/report", { method: "POST", headers: { "content-type": "application/json" }, body });

function clearDataDir() {
  for (const f of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, f), { recursive: true, force: true });
}

beforeEach(clearDataDir);

describe("defect 1 + 2: stale writes and browser-mirror merge", () => {
  it("PUT with an older updatedAt than the stored copy returns 409 and leaves the file alone", async () => {
    const newer = { ...valid(), updatedAt: "2026-12-28T12:00:00.000Z", zeroHintStreak: 5 };
    expect((await PUT(json(newer))).status).toBe(200);
    const older = { ...valid(), updatedAt: "2026-12-28T11:00:00.000Z", zeroHintStreak: 1 };
    const res = await PUT(json(older));
    expect(res.status).toBe(409);
    expect(readJson<LearnerState>(STATE_FILE)?.zeroHintStreak).toBe(5);
  });

  it("PUT with a newer or equal updatedAt is accepted", async () => {
    expect((await PUT(json({ ...valid(), updatedAt: "2026-12-28T12:00:00.000Z" }))).status).toBe(200);
    expect((await PUT(json({ ...valid(), updatedAt: "2026-12-28T12:00:00.000Z" }))).status).toBe(200);
    expect((await PUT(json({ ...valid(), updatedAt: "2026-12-28T13:00:00.000Z" }))).status).toBe(200);
  });

  it("pickNewerState keeps the browser mirror when it has later progress", () => {
    const server = { ...valid(), updatedAt: "2026-12-28T10:00:00.000Z", zeroHintStreak: 1 };
    const mirror = { ...valid(), updatedAt: "2026-12-28T11:00:00.000Z", zeroHintStreak: 4 };
    expect(pickNewerState(server, mirror).zeroHintStreak).toBe(4);
  });

  it("pickNewerState keeps the server copy when it is newer or there is no mirror", () => {
    const server = { ...valid(), updatedAt: "2026-12-28T12:00:00.000Z", zeroHintStreak: 2 };
    const mirror = { ...valid(), updatedAt: "2026-12-28T11:00:00.000Z", zeroHintStreak: 9 };
    expect(pickNewerState(server, mirror).zeroHintStreak).toBe(2);
    expect(pickNewerState(server, null)).toBe(server);
  });
});

describe("defect 3: report POST body handling", () => {
  it("rejects a JSON null body with 422 instead of throwing", async () => {
    const res = await POST(post("null"));
    expect(res.status).toBe(422);
  });

  it("rejects a JSON array body with 422", async () => {
    expect((await POST(post("[1,2]"))).status).toBe(422);
  });

  it("drill entries keep only the known fields", async () => {
    const res = await POST(post(JSON.stringify({ kind: "drill", entry: { skill: "x2", correct: true, errorTag: null, latencyMs: 900, hintsUsed: 0, evil: "x", at: "1999-01-01" } })));
    expect(res.status).toBe(200);
    const log = readJson<{ sessions: Record<string, unknown>[] }>(SESSION_LOG_FILE);
    const entry = log!.sessions[0];
    expect(Object.keys(entry).sort()).toEqual(["at", "correct", "errorTag", "hintsUsed", "latencyMs", "skill"]);
    expect(entry.evil).toBeUndefined();
  });
});

describe("defect 4: migrate with an invalid v1 updatedAt", () => {
  it("does not throw and falls back to a valid ISO timestamp", () => {
    const migrated = migrateState({ schemaVersion: 1, updatedAt: "not a date", rules: {} });
    expect(migrated).not.toBeNull();
    expect(Number.isNaN(Date.parse(migrated!.updatedAt))).toBe(false);
  });

  it("GET route serves a v1 file with an invalid updatedAt with 200", async () => {
    fs.writeFileSync(STATE_FILE, JSON.stringify({ schemaVersion: 1, updatedAt: "garbage", rules: {} }));
    const res = await GET(new Request("http://localhost/api/state"));
    expect(res.status).toBe(200);
  });
});

describe("defect 5: validateLearnerState field checks", () => {
  it("accepts a fresh state", () => {
    expect(validateLearnerState(valid())).toBeNull();
  });

  it.each([
    ["correct greater than attempts", { attempts: 2, correct: 3 }],
    ["negative attempts", { attempts: -1, correct: 0 }],
    ["last20 longer than HISTORY_KEEP (50)", { attempts: 51, correct: 0, last20: Array(51).fill(false) }],
    ["last20 with non-boolean", { attempts: 1, correct: 0, last20: ["yes"] }],
    ["box 0", { attempts: 0, correct: 0, box: 0 }],
    ["box 6", { attempts: 0, correct: 0, box: 6 }],
    ["dueAt not ISO", { attempts: 0, correct: 0, dueAt: "tomorrow" }],
    ["lastPracticedAt not ISO", { attempts: 0, correct: 0, lastPracticedAt: 12345 }],
    ["negative mod9Checks", { attempts: 0, correct: 0, mod9Checks: -1 }],
  ])("rejects a skill with %s", (_label, progress) => {
    expect(validateLearnerState(withSkill({ box: 1, last20: [], dueAt: null, lastPracticedAt: null, mod9Checks: 0, ...progress }))).not.toBeNull();
  });

  it("rejects negative or fractional openErrorTags values", () => {
    expect(validateLearnerState({ ...valid(), openErrorTags: { missed_odd_plus_5: -1 } })).not.toBeNull();
    expect(validateLearnerState({ ...valid(), openErrorTags: { missed_odd_plus_5: 1.5 } })).not.toBeNull();
  });

  it("rejects non-integer recentLatencyMs elements", () => {
    expect(validateLearnerState({ ...valid(), recentLatencyMs: [1.5] })).not.toBeNull();
    expect(validateLearnerState({ ...valid(), recentLatencyMs: [-3] })).not.toBeNull();
  });

  it("rejects duplicate unlocked skills", () => {
    expect(validateLearnerState({ ...valid(), unlocked: ["x2", "x2"] })).not.toBeNull();
  });
});

describe("defect 5: request body cap", () => {
  it("rejects a body over 256 KB with 413 on PUT /api/state", async () => {
    const big = JSON.stringify({ ...valid(), pad: "a".repeat(MAX_BODY_BYTES) });
    expect((await PUT(json(big))).status).toBe(413);
  });

  it("rejects a body over 256 KB with 413 on POST /api/report", async () => {
    const res = await POST(post(JSON.stringify({ kind: "drill", pad: "a".repeat(MAX_BODY_BYTES) })));
    expect(res.status).toBe(413);
  });

  it("readJsonBody returns 400 for invalid JSON", async () => {
    const res = await readJsonBody(new Request("http://x", { method: "POST", body: "{nope" }));
    expect(res).toMatchObject({ ok: false, status: 400 });
  });
});

describe("defect 6: atomic writes and corrupt files", () => {
  it("writeJsonAtomic leaves no temp file behind after a successful write", () => {
    writeJsonAtomic(STATE_FILE, { a: 1 });
    expect(fs.readdirSync(DATA_DIR).filter((f) => f.endsWith(".tmp"))).toEqual([]);
    expect(readJson<{ a: number }>(STATE_FILE)).toEqual({ a: 1 });
  });

  it("writeJsonAtomic removes its temp file and rethrows when the rename fails", () => {
    fs.mkdirSync(path.join(DATA_DIR, "blocker"));
    fs.writeFileSync(path.join(DATA_DIR, "blocker", "keep.txt"), "x");
    expect(() => writeJsonAtomic(path.join(DATA_DIR, "blocker"), { a: 1 })).toThrow();
    expect(fs.readdirSync(DATA_DIR).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });

  it("readJson throws StateFileError on corrupt JSON and does not modify the file", () => {
    fs.writeFileSync(STATE_FILE, "{ not json");
    expect(() => readJson(STATE_FILE)).toThrow(StateFileError);
    expect(fs.readFileSync(STATE_FILE, "utf8")).toBe("{ not json");
  });

  it("GET /api/state maps a corrupt file to 500 with a fixed message and keeps the file", async () => {
    fs.writeFileSync(STATE_FILE, "{ not json");
    const res = await GET(new Request("http://localhost/api/state"));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "state file unreadable" });
    expect(fs.readFileSync(STATE_FILE, "utf8")).toBe("{ not json");
  });

  it("PUT /api/state maps a corrupt file to 500 and does not overwrite it", async () => {
    fs.writeFileSync(STATE_FILE, "{ not json");
    const res = await PUT(json(valid()));
    expect(res.status).toBe(500);
    expect(fs.readFileSync(STATE_FILE, "utf8")).toBe("{ not json");
  });

  it("POST /api/report maps a corrupt session log to 500 and keeps the file", async () => {
    fs.writeFileSync(SESSION_LOG_FILE, "{ not json");
    const res = await POST(post(JSON.stringify({ kind: "drill", entry: { skill: "x2", correct: true } })));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "state file unreadable" });
    expect(fs.readFileSync(SESSION_LOG_FILE, "utf8")).toBe("{ not json");
  });
});

describe("attempt ids", () => {
  it("two quiz attempts recorded at the same instant get different ids and both persist", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    try {
      const body = JSON.stringify({ kind: "quiz", items: [{ skill: "x2", correct: true, latencyMs: 900, errorTag: null, expected: "24", submitted: "24" }] });
      const a = await (await POST(post(body))).json();
      const b = await (await POST(post(body))).json();
      expect(a.id).not.toBe(b.id);
      expect(readAttempts(DATA_DIR).map((x) => x.id)).toEqual([a.id, b.id]);
    } finally {
      vi.useRealTimers();
    }
  });
});
