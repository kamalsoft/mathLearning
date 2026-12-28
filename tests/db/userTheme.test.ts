// Migration 006 (account theme, demo index) and the theme and demo-account data paths. Temp databases only.
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MIGRATIONS_DIR, migrate } from "../../src/lib/db/migrate";
import * as repo from "../../src/lib/db/repositories/users";
import { toPublic, validateStoredUser, type User } from "../../src/lib/auth/userStore";
import { openTempDb, type TempDb } from "../support/tempDb";
import { user as seedUser, ulid } from "./helpers";

let t: TempDb | null = null;
afterEach(() => { t?.close(); t = null; });

const demo = (n: number): User => ({
  id: ulid(100 + n), email: `demo-${n}@demo.mental-math.local`, name: "Demo learner", passwordHash: "hash", role: "learner",
  status: "approved", group: "demo", isDemo: true, createdAt: "2026-01-01T00:00:00.000Z", lastSignInAt: null,
  profile: { ageBand: "25-44", studyLevel: "self-taught", goal: "", dailyMinutes: 15, timezone: "UTC", reminders: false },
});

describe("account theme (SQLite)", () => {
  it("round-trips setTheme through the users row and the public shape", () => {
    t = openTempDb();
    const id = seedUser(t.db, 1);
    expect(repo.findUserById(t.db, id)?.theme).toBe("system");
    repo.setTheme(t.db, id, "dark");
    expect(repo.findUserById(t.db, id)?.theme).toBe("dark");
    expect(repo.listUserRows(t.db).find((u) => u.id === id)?.theme).toBe("dark");
    repo.setTheme(t.db, id, "light");
    expect(repo.findUserByEmail(t.db, "user1@example.io")?.theme).toBe("light");
  });

  it("rejects a value outside light, dark, system at the database", () => {
    t = openTempDb();
    const id = seedUser(t.db, 2);
    expect(() => t!.db.prepare("UPDATE users SET theme = 'sepia' WHERE id = ?").run(id)).toThrow(/CHECK/);
  });

  it("countAdmins counts through a bound parameter", () => {
    t = openTempDb();
    seedUser(t.db, 3, "admin");
    seedUser(t.db, 4);
    expect(repo.countAdmins(t.db)).toBe(1);
  });

  it("legacy rows written before migration 006 read as system", () => {
    t = openTempDb(false);
    const dir = path.join(t.dir, "to005");
    fs.mkdirSync(dir);
    for (const f of fs.readdirSync(MIGRATIONS_DIR).filter((f) => Number(f.slice(0, 3)) <= 5)) fs.copyFileSync(path.join(MIGRATIONS_DIR, f), path.join(dir, f));
    migrate(t.db, { backupDir: path.join(t.dir, "backups"), dir });
    t.db.prepare("INSERT INTO users (id, email, name, role, status, is_demo, age_band, study_level, goal, daily_minutes, timezone, reminders, created_at, password_hash) VALUES (?, 'old@example.io', 'Old', 'learner', 'approved', 0, '25-44', 'self-taught', '', 15, 'UTC', 0, '2026-01-01T00:00:00.000Z', 'hash')").run(ulid(9));
    migrate(t.db, { backupDir: path.join(t.dir, "backups") });
    expect(repo.findUserById(t.db, ulid(9))?.theme).toBe("system");
  });

  it("migration 006 lets two demo accounts exist at once and replaces the one-demo index", () => {
    t = openTempDb();
    repo.insertUser(t.db, demo(1));
    repo.insertUser(t.db, demo(2));
    expect(repo.listUserRows(t.db).filter((u) => u.isDemo)).toHaveLength(2);
    const idx = t.db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'users' ORDER BY name").all() as { name: string; sql: string | null }[];
    expect(idx.map((i) => i.name)).toContain("users_demo_created");
    expect(idx.map((i) => i.name)).not.toContain("users_one_demo");
  });

  it("a DB migrated only to 005 gets the new demo index and loses the one-demo index", () => {
    t = openTempDb(false);
    const dir = path.join(t.dir, "to005");
    fs.mkdirSync(dir);
    for (const f of fs.readdirSync(MIGRATIONS_DIR).filter((f) => Number(f.slice(0, 3)) <= 5)) fs.copyFileSync(path.join(MIGRATIONS_DIR, f), path.join(dir, f));
    migrate(t.db, { backupDir: path.join(t.dir, "backups"), dir });
    const before = t.db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'users_one_demo'").all();
    expect(before).toHaveLength(1);
    migrate(t.db, { backupDir: path.join(t.dir, "backups") });
    expect(t.db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'users_one_demo'").all()).toEqual([]);
    expect(t.db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'users_demo_created'").all()).toHaveLength(1);
  });
});

describe("account theme (JSON mode)", () => {
  it("accepts a stored user with no theme and reads it as system", () => {
    const u = demo(3);
    expect(validateStoredUser(u)).toBe(true);
    expect(toPublic(u).theme).toBe("system");
  });

  it("accepts a stored theme of light, dark or system and rejects anything else", () => {
    expect(validateStoredUser({ ...demo(4), theme: "dark" })).toBe(true);
    expect(validateStoredUser({ ...demo(5), theme: "sepia" })).toBe(false);
  });

  it("public shape carries the stored theme", () => {
    expect(toPublic({ ...demo(6), theme: "light" }).theme).toBe("light");
  });
});
