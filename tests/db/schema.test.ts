import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_PATH } from "../../src/lib/path";
import { DEFAULT_RULES } from "../../src/lib/rules";
import { SKILL_ORDER, SKILL_STAGE } from "../../src/lib/skills";
import { ERROR_TAGS } from "../../src/lib/db/refData";
import { DEMO_LIST_SQL } from "../../src/lib/db/repositories/users";
import { openTempDb, type TempDb } from "../support/tempDb";

let t: TempDb | null = null;
afterEach(() => { t?.close(); t = null; });

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const insertUser = (db: TempDb["db"], id: string, email: string, extra: Record<string, unknown> = {}) =>
  db.prepare(`INSERT INTO users (id, email, name, password_hash, role, status, is_demo, age_band, study_level, goal, daily_minutes, timezone, reminders, created_at)
    VALUES (?, ?, 'N', 'h', 'learner', 'approved', ?, '25-44', 'self-taught', 'g', 15, 'UTC', 0, '2026-01-01T00:00:00.000Z')`)
    .run(id, email, extra.is_demo ?? 0);

describe("schema constraints", () => {
  it("rejects an email with upper case letters", () => {
    t = openTempDb();
    expect(() => insertUser(t!.db, ID(1), "Ann@Example.io")).toThrow(/CHECK constraint/);
  });

  it("enforces unique email regardless of case once stored in lower case", () => {
    t = openTempDb();
    insertUser(t.db, ID(1), "ann@example.io");
    expect(() => insertUser(t!.db, ID(2), "ann@example.io")).toThrow(/UNIQUE constraint/);
  });

  it("enforces foreign keys", () => {
    t = openTempDb();
    expect(() => t!.db.prepare("INSERT INTO learner_state (user_id, started_on, active_skill_id, updated_at) VALUES (?, '2026-01-01', 'x2', '2026-01-01T00:00:00.000Z')").run(ID(9)))
      .toThrow(/FOREIGN KEY constraint/);
    expect(t.db.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  it("the demo list query searches users_demo_created instead of scanning users", () => {
    t = openTempDb();
    const plan = (t.db.prepare(`EXPLAIN QUERY PLAN ${DEMO_LIST_SQL}`).all() as { detail: string }[]).map((r) => r.detail).join(" | ");
    expect(plan).toMatch(/SEARCH users USING INDEX users_demo_created/);
    expect(plan).not.toMatch(/SCAN users/);
  });

  it("allows many demo accounts (migration 006 replaced the one-demo unique index)", () => {
    t = openTempDb();
    insertUser(t.db, ID(1), "demo@mental-math.local", { is_demo: 1 });
    expect(() => insertUser(t!.db, ID(2), "other@example.io", { is_demo: 1 })).not.toThrow();
  });

  it("checks session token hashes are 64 lower-case hex characters", () => {
    t = openTempDb();
    insertUser(t.db, ID(1), "ann@example.io");
    expect(() => t!.db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES ('ABC', ?, 'a', 'b')").run(ID(1))).toThrow(/CHECK constraint/);
  });

  it("seeds skills, error tags, rules and the path to match the code", () => {
    t = openTempDb();
    const skills = t.db.prepare("SELECT id, stage, default_position FROM skills ORDER BY default_position").all() as { id: string; stage: number; default_position: number }[];
    expect(skills.map((s) => s.id)).toEqual(SKILL_ORDER);
    for (const s of skills) expect(s.stage).toBe(SKILL_STAGE[s.id as keyof typeof SKILL_STAGE]);
    const tags = (t.db.prepare("SELECT id FROM error_tags ORDER BY id").all() as { id: string }[]).map((r) => r.id);
    expect(tags).toEqual([...ERROR_TAGS].sort());
    const rules = t.db.prepare("SELECT stage, mastery_threshold, mastery_window, min_attempts_per_skill, mod_nine_min_percent, max_open_error_tags FROM rules ORDER BY stage").all() as { stage: number; mastery_threshold: number; mastery_window: number; min_attempts_per_skill: number; mod_nine_min_percent: number; max_open_error_tags: number }[];
    expect(rules.map((r) => r.stage)).toEqual([1, 2, 3, 4, 5]);
    expect(rules[0]).toMatchObject({ mastery_threshold: DEFAULT_RULES.stages[0].masteryThreshold, mastery_window: DEFAULT_RULES.stages[0].masteryWindow });
    for (const k of [1, 2, 3, 4, 5] as const) {
      const row = t.db.prepare("SELECT skill_id FROM learning_path WHERE stage = ? ORDER BY position").all(k) as { skill_id: string }[];
      expect(row.map((r) => r.skill_id)).toEqual(DEFAULT_PATH.stages[String(k) as "1"]);
    }
  });

  it("rejects a skill listed in two stages of the learning path (decision D3)", () => {
    t = openTempDb();
    expect(() => t!.db.prepare("INSERT INTO learning_path (stage, position, skill_id) VALUES (5, 9, 'x2')").run()).toThrow(/UNIQUE constraint/);
  });

  it("uses an index, not a table scan, for the hot lookups", () => {
    t = openTempDb();
    const plan = (sql: string) => (t!.db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all("x") as { detail: string }[]).map((r) => r.detail).join(" | ");
    const byEmail = plan("SELECT id FROM users WHERE email = ?");
    expect(byEmail).toMatch(/SEARCH/);
    expect(byEmail).not.toMatch(/SCAN users/);
    const byToken = plan("SELECT user_id FROM sessions WHERE token_hash = ?");
    expect(byToken).toMatch(/SEARCH/);
    expect(byToken).not.toMatch(/SCAN sessions/);
    const byUserState = plan("SELECT * FROM learner_state WHERE user_id = ?");
    expect(byUserState).toMatch(/SEARCH/);
    expect(byUserState).not.toMatch(/SCAN learner_state/);
    const attempts = plan("SELECT id FROM attempts WHERE user_id = ? ORDER BY at");
    expect(attempts).toMatch(/SEARCH attempts USING INDEX attempts_user_time/);
  });
});
