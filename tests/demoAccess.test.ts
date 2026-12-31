import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/apiPaths";
import { DEFAULT_DEMO_ACCESS, DEFAULT_DEMO_ITEMS, DemoAccessError, validateDemoAccess, type DemoSection } from "@/lib/demoAccess";
import { demoItemShown, loadDemoAccess, storeDemoAccess } from "@/lib/demoAccessStore";
import { requireSection, requireSubmitting } from "@/lib/auth/guard";
import { createSession } from "@/lib/auth/sessions";
import { startDemoVisitor } from "@/lib/demoStore";
import { demoSeedState } from "@/lib/demo";
import { emptyProgress } from "@/lib/skills";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as signin } from "@/app/api/auth/signin/route";
import { GET as me, PATCH as patchMe } from "@/app/api/auth/me/route";
import { GET as adminGet, PUT as adminPut } from "@/app/api/admin/demo-access/route";
import { GET as demoGet } from "@/app/api/demo-access/route";
import { GET as stateGet, PUT as statePut } from "@/app/api/state/route";
import { GET as reportGet, POST as reportPost } from "@/app/api/report/route";
import { GET as assignmentsGet } from "@/app/api/assignments/route";
import { GET as rulesGet } from "@/app/api/rules/route";
import { approvePending, PROFILE, PASSWORD, reqJson, cookieOf } from "./support/accounts";

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "demo-access-test-"));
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

const FIXED = new Date("2026-12-28T10:00:00.000Z");
const DENIED = "Available after you sign up to the app";

beforeEach(() => {
  // Demos last 24 hours. Pin only the Date clock to FIXED, so a demo made at FIXED is not expired by today's date.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(FIXED);
  for (const f of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, f), { recursive: true, force: true });
});

afterEach(() => {
  vi.useRealTimers();
});

// Only the listed sections are on; everything else is off.
const only = (...on: DemoSection[]) => ({
  schemaVersion: 1 as const,
  sections: { learn: false, practice: false, assignments: false, report: false, settings: false, ...Object.fromEntries(on.map((s) => [s, true])) } as Record<DemoSection, boolean>,
  items: DEFAULT_DEMO_ITEMS,
});

async function demoCookie(): Promise<string> {
  const user = await startDemoVisitor(FIXED);
  return `mma_session=${await createSession(user.id)}`;
}

async function learnerAndAdmin() {
  await signup(reqJson("/api/auth/signup", "POST", { name: "Admin", email: "admin@example.com", password: PASSWORD, profile: PROFILE }));
  const learnerRes = await signup(reqJson("/api/auth/signup", "POST", { name: "Ana", email: "ana@example.com", password: PASSWORD, profile: PROFILE }));
  const learner = await approvePending(learnerRes, "ana@example.com", PASSWORD);
  const admin = cookieOf(await signin(reqJson("/api/auth/signin", "POST", { email: "admin@example.com", password: PASSWORD })));
  return { admin, learner };
}

describe("validateDemoAccess", () => {
  it("accepts the defaults and returns only the known keys", () => {
    expect(validateDemoAccess(DEFAULT_DEMO_ACCESS)).toEqual(DEFAULT_DEMO_ACCESS);
    expect(DEFAULT_DEMO_ACCESS.sections).toEqual({ learn: true, practice: true, assignments: false, report: false, settings: false });
  });

  it("rejects unknown top-level keys, unknown sections, non-boolean switches and missing sections", () => {
    const bad: unknown[] = [
      { ...DEFAULT_DEMO_ACCESS, extra: true },
      { ...DEFAULT_DEMO_ACCESS, sections: { ...DEFAULT_DEMO_ACCESS.sections, admin: true } },
      { ...DEFAULT_DEMO_ACCESS, sections: { ...DEFAULT_DEMO_ACCESS.sections, learn: "yes" } },
      { schemaVersion: 1, sections: { learn: true, practice: true, assignments: false, report: false }, items: DEFAULT_DEMO_ITEMS },
      { ...DEFAULT_DEMO_ACCESS, schemaVersion: 2 },
      [], null, "demo",
    ];
    for (const raw of bad) expect(() => validateDemoAccess(raw)).toThrow(DemoAccessError);
  });

  it("reports the offending field names", () => {
    try {
      validateDemoAccess({ schemaVersion: 1, sections: { learn: 1, bogus: true, practice: true, assignments: false, report: false, settings: false } });
      throw new Error("expected a throw");
    } catch (err) {
      expect((err as DemoAccessError).fields).toEqual({ "sections.learn": "must be true or false", "sections.bogus": "unknown section" });
    }
  });

  it("falls back to the defaults when no file exists", () => {
    expect(loadDemoAccess()).toEqual(DEFAULT_DEMO_ACCESS);
  });
});

describe("demo-access routes", () => {
  it("admin PUT stores the switches and GET returns them; a learner gets 403 on PUT and can read GET", async () => {
    const { admin, learner } = await learnerAndAdmin();
    const next = only("practice", "report");
    const put = await adminPut(reqJson("/api/admin/demo-access", "PUT", next, admin));
    expect(put.status).toBe(200);
    expect(loadDemoAccess()).toEqual(next);
    expect(await (await adminGet(reqJson("/api/admin/demo-access", "GET", undefined, admin))).json()).toEqual(next);

    const denied = await adminPut(reqJson("/api/admin/demo-access", "PUT", next, learner));
    expect(denied.status).toBe(403);
    expect(loadDemoAccess()).toEqual(next);
    expect((await demoGet(reqJson("/api/demo-access", "GET", undefined, learner))).status).toBe(200);
  });

  it("admin PUT with an invalid body returns 422 and leaves the file unchanged", async () => {
    const { admin } = await learnerAndAdmin();
    const res = await adminPut(reqJson("/api/admin/demo-access", "PUT", { schemaVersion: 1, sections: { learn: "x" } }, admin));
    expect(res.status).toBe(422);
    expect(loadDemoAccess()).toEqual(DEFAULT_DEMO_ACCESS);
  });

  it("GET /api/demo-access needs a session", async () => {
    expect((await demoGet(reqJson("/api/demo-access", "GET"))).status).toBe(401);
  });
});

describe("requireSection", () => {
  it("learners and admins pass every section, even when all demo switches are off", async () => {
    const { admin, learner } = await learnerAndAdmin();
    storeDemoAccess(only());
    for (const section of ["learn", "practice", "assignments", "report", "settings"] as const) {
      expect(await requireSection(reqJson("/x", "GET", undefined, learner), section)).toMatchObject({ user: { role: "learner" } });
      expect(await requireSection(reqJson("/x", "GET", undefined, admin), section)).toMatchObject({ user: { role: "admin" } });
    }
  });

  it("a demo account gets 403 with the sign-up message for each section that is off, and passes when it is on", async () => {
    const cookie = await demoCookie();
    for (const section of ["practice", "assignments", "report", "settings"] as const) {
      storeDemoAccess(only());
      const off = await requireSection(reqJson("/x", "GET", undefined, cookie), section);
      expect(off).toBeInstanceOf(Response);
      expect((off as Response).status).toBe(403);
      expect(await (off as Response).json()).toEqual({ error: DENIED, section });

      storeDemoAccess(only(section));
      expect(await requireSection(reqJson("/x", "GET", undefined, cookie), section)).toMatchObject({ user: { isDemo: true } });
    }
  });

  it("a demo account with an unreadable switch file is refused (fails closed)", async () => {
    const cookie = await demoCookie();
    fs.writeFileSync(path.join(DATA_DIR, "demo-access.json"), "{not json");
    const res = await requireSection(reqJson("/x", "GET", undefined, cookie), "practice");
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).status).toBe(403);
  });
});

// Each gated route: a demo account is refused with 403 while its section is off, passes when on, and a learner always passes.
const gated: { name: string; section: DemoSection; call: (cookie: string) => Promise<Response> }[] = [
  { name: "GET /api/state", section: "practice", call: (c) => stateGet(reqJson("/api/state", "GET", undefined, c)) },
  { name: "PUT /api/state", section: "practice", call: (c) => statePut(reqJson("/api/state", "PUT", demoSeedState(FIXED), c)) },
  { name: "POST /api/report (drill)", section: "practice", call: (c) => reportPost(reqJson("/api/report", "POST", { kind: "drill", entry: { skill: "x2", correct: true } }, c)) },
  { name: "GET /api/report", section: "report", call: (c) => reportGet(reqJson("/api/report", "GET", undefined, c)) },
  { name: "POST /api/report (quiz)", section: "report", call: (c) => reportPost(reqJson("/api/report", "POST", { kind: "quiz", items: [{ skill: "x2", correct: true, latencyMs: 1200, errorTag: null, expected: "2", submitted: "2" }] }, c)) },
  { name: "GET /api/assignments", section: "assignments", call: (c) => assignmentsGet(reqJson("/api/assignments", "GET", undefined, c)) },
  { name: "PATCH /api/auth/me", section: "settings", call: (c) => patchMe(reqJson("/api/auth/me", "PATCH", { name: "Demo" }, c)) },
];

describe("gated routes", () => {
  for (const route of gated) {
    it(`${route.name} follows the ${route.section} switch for demo accounts and always passes for learners`, async () => {
      const { learner } = await learnerAndAdmin();
      const cookie = await demoCookie();

      storeDemoAccess(only());
      const off = await route.call(cookie);
      expect(off.status).toBe(403);
      expect(await off.json()).toEqual({ error: DENIED, section: route.section });

      storeDemoAccess(only(route.section));
      expect((await route.call(cookie)).status).not.toBe(403);

      storeDemoAccess(only());
      expect((await route.call(learner)).status).not.toBe(403);
    });
  }

  it("GET /api/rules is not gated: a demo account reads the rules with every switch off", async () => {
    const cookie = await demoCookie();
    storeDemoAccess(only());
    expect((await rulesGet(reqJson("/api/rules", "GET", undefined, cookie))).status).toBe(200);
    expect((await me(reqJson("/api/auth/me", "GET", undefined, cookie))).status).toBe(200);
  });
});

describe("demo item lists", () => {
  it("defaults to every Learn module and practice skill when items are missing", () => {
    const cfg = validateDemoAccess({ schemaVersion: 1, sections: DEFAULT_DEMO_ACCESS.sections });
    expect(cfg.items).toEqual(DEFAULT_DEMO_ITEMS);
  });

  it("keeps the selected items in canonical order", () => {
    const cfg = validateDemoAccess({ ...only("learn", "practice"), items: { learn: ["stage2", "foundations"], practice: ["mod9", "eleven_add"] } });
    expect(cfg.items.learn).toEqual(DEFAULT_DEMO_ITEMS.learn.filter((id) => ["foundations", "stage2"].includes(id)));
    expect(cfg.items.practice).toEqual(DEFAULT_DEMO_ITEMS.practice.filter((id) => ["eleven_add", "mod9"].includes(id)));
  });

  it("rejects unknown, duplicate and empty item lists", () => {
    expect(() => validateDemoAccess({ ...only("practice"), items: { practice: ["nope"] } })).toThrow(DemoAccessError);
    expect(() => validateDemoAccess({ ...only("practice"), items: { practice: ["mod9", "mod9"] } })).toThrow(DemoAccessError);
    expect(() => validateDemoAccess({ ...only("learn"), items: { learn: [] } })).toThrow(DemoAccessError);
    expect(() => validateDemoAccess({ ...only("learn"), items: { other: ["foundations"] } })).toThrow(DemoAccessError);
  });
});

describe("demo visitors' items", () => {
  it("a demo visitor is refused submissions even when the assignments switch is on", async () => {
    const cookie = await demoCookie();
    storeDemoAccess(only("assignments"));
    const res = await requireSubmitting(reqJson("/x", "POST", undefined, cookie), "assignments");
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).status).toBe(403);
    expect(await (res as Response).json()).toEqual({ error: DENIED, section: "assignments" });
  });

  it("a learner can still submit", async () => {
    const { learner } = await learnerAndAdmin();
    expect(await requireSubmitting(reqJson("/x", "POST", undefined, learner), "assignments")).toMatchObject({ user: { role: "learner" } });
  });

  it("demoItemShown reads the ticked items and fails closed on an unreadable file", () => {
    storeDemoAccess({ ...only("settings"), items: { ...DEFAULT_DEMO_ITEMS, settings: ["appearance"] } });
    expect(demoItemShown("settings", "appearance")).toBe(true);
    expect(demoItemShown("settings", "account")).toBe(false);
    fs.writeFileSync(path.join(DATA_DIR, "demo-access.json"), "{not json");
    expect(demoItemShown("settings", "appearance")).toBe(false);
  });
});

describe("demo practice limit", () => {
  it("a demo visitor's progress save is refused for a skill outside the ticked list, and accepted inside it", async () => {
    const cookie = await demoCookie();
    storeDemoAccess({ ...only("practice"), items: { ...DEFAULT_DEMO_ITEMS, practice: ["eleven_add"] } });
    const got = await stateGet(reqJson("/api/state", "GET", undefined, cookie));
    const base = (await got.json()) as { skills: Record<string, { attempts: number }>; updatedAt: string };
    const later = new Date(Date.parse(base.updatedAt) + 1000).toISOString();
    const touch = (skill: string) => {
      const p = base.skills[skill] ?? emptyProgress();
      return { ...base, updatedAt: later, skills: { ...base.skills, [skill]: { ...p, attempts: p.attempts + 1 } } };
    };

    const refused = await statePut(reqJson("/api/state", "PUT", touch("mod9"), cookie));
    expect(refused.status).toBe(403);
    const allowed = await statePut(reqJson("/api/state", "PUT", touch("eleven_add"), cookie));
    expect(allowed.status).toBe(200);
  });
});
