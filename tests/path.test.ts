import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, PATH_FILE } from "@/lib/apiPaths";
import { SKILL_ORDER, SKILL_STAGE, nextSkill, orderFor, stageFor, type SkillId } from "@/lib/skills";
import { DEFAULT_PATH, validatePath, type PathConfig } from "@/lib/path";
import { loadPath } from "@/lib/pathStore";
import { activeSkillFor, initialState } from "@/lib/state";
import { canAdvance } from "@/lib/rules";
import { assignmentLevel } from "@/lib/assignments";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as getPath, PUT as putPath } from "@/app/api/admin/path/route";
import { PROFILE, PASSWORD, reqJson, cookieOf } from "./support/accounts";

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "path-test-"));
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

beforeEach(() => {
  for (const f of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, f), { recursive: true, force: true });
});

const NOW = new Date("2026-12-28T10:00:00.000Z");
const clone = (p: PathConfig): PathConfig => structuredClone(p);

describe("DEFAULT_PATH", () => {
  it("equals the current SKILL_STAGE / SKILL_ORDER grouping", () => {
    for (const k of ["1", "2", "3", "4", "5"] as const) {
      expect(DEFAULT_PATH.stages[k]).toEqual(SKILL_ORDER.filter((s) => SKILL_STAGE[s] === Number(k)));
    }
    expect(Object.values(DEFAULT_PATH.stages).flat()).toEqual(SKILL_ORDER.filter((s) => SKILL_STAGE[s] >= 1));
    expect(validatePath(DEFAULT_PATH)).toEqual({ ok: true, value: DEFAULT_PATH });
  });

  it("the default-path helpers give the same answers as the static grouping", () => {
    for (const s of SKILL_ORDER) {
      expect(stageFor(s, DEFAULT_PATH)).toBe(SKILL_STAGE[s]);
      expect(stageFor(s)).toBe(SKILL_STAGE[s]);
    }
    expect(orderFor(DEFAULT_PATH)).toEqual(SKILL_ORDER);
    for (const s of SKILL_ORDER) expect(nextSkill(s, DEFAULT_PATH)).toBe(nextSkill(s));
  });
});

describe("validatePath", () => {
  const fieldsOf = (raw: unknown) => {
    const r = validatePath(raw);
    if (r.ok) throw new Error("expected invalid");
    return r.fields;
  };

  it("rejects a duplicate skill with a field error on the second occurrence", () => {
    const raw = clone(DEFAULT_PATH);
    raw.stages["2"] = [...raw.stages["2"], "x2"];
    const fields = fieldsOf(raw);
    expect(Object.keys(fields).some((k) => k.startsWith("stages.2["))).toBe(true);
    expect(Object.values(fields).join(" ")).toMatch(/duplicate skill x2/);
  });

  it("rejects a missing skill", () => {
    const raw = clone(DEFAULT_PATH);
    raw.stages["1"] = raw.stages["1"].filter((s) => s !== "x9");
    expect(fieldsOf(raw)).toHaveProperty("skills.x9");
  });

  it("rejects an unknown skill and an unknown stage key", () => {
    const raw = clone(DEFAULT_PATH) as unknown as { stages: Record<string, string[]> };
    raw.stages["1"] = [...raw.stages["1"], "not_a_skill"];
    raw.stages["9"] = [];
    const fields = fieldsOf(raw);
    expect(Object.values(fields).join(" ")).toMatch(/unknown skill/);
    expect(fields).toHaveProperty("stages.9");
  });

  it("rejects an empty stage", () => {
    const raw = clone(DEFAULT_PATH) as unknown as { stages: Record<string, SkillId[]> };
    raw.stages["3"] = [];
    expect(fieldsOf(raw)).toHaveProperty("stages.3");
  });

  it("rejects a non-object body and a wrong schemaVersion", () => {
    expect(validatePath("nope").ok).toBe(false);
    expect(fieldsOf({ ...clone(DEFAULT_PATH), schemaVersion: 2 })).toHaveProperty("schemaVersion");
  });
});

describe("a custom path drives progression", () => {
  it("stageFor and orderFor follow the path, not the static grouping", () => {
    const moved: PathConfig = clone(DEFAULT_PATH);
    moved.stages["1"] = [...moved.stages["1"], "mod9"];
    moved.stages["2"] = moved.stages["2"].filter((s) => s !== "mod9");
    expect(stageFor("mod9", moved)).toBe(1);
    expect(stageFor("mod9")).toBe(2);
    expect(orderFor(moved).indexOf("mod9")).toBeGreaterThan(orderFor(moved).indexOf("x3"));
    expect(nextSkill("x3", moved)).toBe(orderFor(moved)[orderFor(moved).indexOf("x3") + 1]);
  });

  it("the next skill and the active skill come from the path", () => {
    const moved: PathConfig = clone(DEFAULT_PATH);
    moved.stages["1"] = ["x2", "x11", "x12", "x5", "x6", "x7", "x9", "x8", "x4", "x3", "eleven_add"];
    moved.stages["2"] = ["mod9"];
    expect(nextSkill("x3", moved)).toBe("eleven_add");
    const state = initialState(NOW);
    state.unlocked = ["x2", "x11"];
    expect(activeSkillFor(state, moved)).toBe("x2");
  });

  it("the gate uses the path stage, and assignments use the path level", () => {
    const state = initialState(NOW);
    state.unlocked = ["x2", "mod9"];
    const moved: PathConfig = clone(DEFAULT_PATH);
    moved.stages["1"] = [...moved.stages["1"], "mod9"];
    moved.stages["2"] = moved.stages["2"].filter((s) => s !== "mod9");
    expect(assignmentLevel(state)).toBe(2);
    expect(assignmentLevel(state, moved)).toBe(1);
    // mod9 is gated in stage 1 on the moved path and in stage 2 on the default path.
    expect(canAdvance(state, 1, undefined, moved).reasons.join(" ")).toMatch(/mod9/);
    expect(canAdvance(state, 1).reasons.join(" ")).not.toMatch(/mod9/);
    expect(canAdvance(state, 2).reasons.join(" ")).toMatch(/mod9/);
  });
});

describe("loadPath and the admin route", () => {
  it("loadPath returns DEFAULT_PATH when no file exists, and the stored path when valid", () => {
    expect(loadPath(path.join(DATA_DIR, "missing.json"))).toEqual(DEFAULT_PATH);
    const moved = clone(DEFAULT_PATH);
    moved.stages["5"] = [...moved.stages["5"]];
    fs.writeFileSync(PATH_FILE, JSON.stringify(moved));
    expect(loadPath(PATH_FILE)).toEqual(moved);
  });

  it("GET and PUT are admin only; PUT writes the validated path; a bad PUT writes nothing", async () => {
    const admin = cookieOf(await signup(reqJson("/api/auth/signup", "POST", { name: "A", email: "a@example.com", password: PASSWORD, profile: PROFILE })));
    expect((await getPath(reqJson("/api/admin/path", "GET", undefined, admin))).status).toBe(200);
    const bad = await putPath(reqJson("/api/admin/path", "PUT", { schemaVersion: 1, stages: { ...DEFAULT_PATH.stages, "1": [] } }, admin));
    expect(bad.status).toBe(422);
    expect(fs.existsSync(PATH_FILE)).toBe(false);
    const good = clone(DEFAULT_PATH);
    good.stages["1"] = [...good.stages["1"]].reverse();
    expect((await putPath(reqJson("/api/admin/path", "PUT", good, admin))).status).toBe(200);
    expect(loadPath(PATH_FILE).stages["1"]).toEqual(good.stages["1"]);
  });
});
