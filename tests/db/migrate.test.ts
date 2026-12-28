import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MIGRATIONS_DIR, listMigrations, migrate, BACKUPS_KEEP } from "../../src/lib/db/migrate";
import { openDatabase } from "../../src/lib/db/connection";
import { openTempDb, tempDir, type TempDb } from "../support/tempDb";

let t: TempDb | null = null;
afterEach(() => { t?.close(); t = null; });

describe("migrations", () => {
  it("lists 001 to 010 in order with checksums", () => {
    const list = listMigrations();
    expect(list.map((m) => m.version)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(list.map((m) => m.name)).toEqual(["init", "rules_path", "assignments", "messages", "social_sign_in", "user_theme", "assignment_tracking", "account_status", "leads_and_automations", "learner_sections"]);
    expect(list.every((m) => /^[0-9a-f]{64}$/.test(m.checksum))).toBe(true);
  });

  it("applies every migration to a fresh file and creates no backup", () => {
    t = openTempDb(false);
    const r = migrate(t.db, { backupDir: path.join(t.dir, "backups") });
    expect(r.applied).toHaveLength(10);
    expect(r.backups).toEqual([]);
    const rows = t.db.prepare("SELECT version FROM schema_migrations ORDER BY version").all();
    expect(rows).toEqual([{ version: 1 }, { version: 2 }, { version: 3 }, { version: 4 }, { version: 5 }, { version: 6 }, { version: 7 }, { version: 8 }, { version: 9 }, { version: 10 }]);
    expect(fs.existsSync(path.join(t.dir, "backups"))).toBe(false);
  });

  it("is idempotent: a second run applies nothing", () => {
    t = openTempDb();
    const again = migrate(t.db, { backupDir: path.join(t.dir, "backups") });
    expect(again.applied).toEqual([]);
    expect(again.backups).toEqual([]);
  });

  it("backs up before each pending migration on a non-empty database, and the backup passes quick_check", () => {
    t = openTempDb(false);
    const dir = MIGRATIONS_DIR;
    const first = path.join(t.dir, "only001");
    fs.mkdirSync(first);
    fs.copyFileSync(path.join(dir, "001_init.sql"), path.join(first, "001_init.sql"));
    migrate(t.db, { backupDir: path.join(t.dir, "backups"), dir: first });
    const r = migrate(t.db, { backupDir: path.join(t.dir, "backups"), dir, now: new Date("2026-12-28T10:15:30Z") });
    expect(r.applied).toHaveLength(9);
    expect(r.backups.map((b) => path.basename(b))).toEqual([
      "20261228-101530-before-002.sqlite", "20261228-101530-before-003.sqlite", "20261228-101530-before-004.sqlite", "20261228-101530-before-005.sqlite", "20261228-101530-before-006.sqlite", "20261228-101530-before-007.sqlite", "20261228-101530-before-008.sqlite", "20261228-101530-before-009.sqlite", "20261228-101530-before-010.sqlite",
    ]);
    expect(fs.statSync(r.backups[0]).mode & 0o777).toBe(0o600);
    const copy = openDatabase(r.backups[0]);
    expect(copy.pragma("quick_check", { simple: true })).toBe("ok");
    expect((copy.prepare("SELECT count(*) AS n FROM skills").get() as { n: number }).n).toBe(20);
    copy.close();
  });

  it("refuses to run when an applied migration file was edited", () => {
    const tdb = openTempDb(false);
    t = tdb;
    const dir = path.join(tdb.dir, "edited");
    fs.mkdirSync(dir);
    for (const f of fs.readdirSync(MIGRATIONS_DIR)) fs.copyFileSync(path.join(MIGRATIONS_DIR, f), path.join(dir, f));
    migrate(tdb.db, { backupDir: path.join(tdb.dir, "backups"), dir });
    fs.appendFileSync(path.join(dir, "001_init.sql"), "\n-- edited\n");
    expect(() => migrate(tdb.db, { backupDir: path.join(tdb.dir, "backups"), dir })).toThrow(/was edited/);
  });

  it(`keeps only the newest ${BACKUPS_KEEP} backups`, () => {
    t = openTempDb(false);
    const dir = path.join(t.dir, "only001");
    fs.mkdirSync(dir);
    fs.copyFileSync(path.join(MIGRATIONS_DIR, "001_init.sql"), path.join(dir, "001_init.sql"));
    const backups = path.join(t.dir, "backups");
    fs.mkdirSync(backups);
    migrate(t.db, { backupDir: backups, dir });
    for (let i = 0; i < 15; i++) fs.writeFileSync(path.join(backups, `20200101-0000${String(10 + i).padStart(2, "0")}-before-002.sqlite`), "old");
    migrate(t.db, { backupDir: backups, dir: MIGRATIONS_DIR, now: new Date("2027-01-01T00:00:00Z") });
    const kept = fs.readdirSync(backups).filter((f) => f.endsWith(".sqlite"));
    expect(kept).toHaveLength(BACKUPS_KEEP);
    expect(kept.some((f) => f.startsWith("20270101-000000"))).toBe(true);
  });

  it("rejects a file with a duplicate migration number", () => {
    const dir = tempDir();
    fs.writeFileSync(path.join(dir, "001_a.sql"), "SELECT 1;");
    fs.writeFileSync(path.join(dir, "001_b.sql"), "SELECT 1;");
    expect(() => listMigrations(dir)).toThrow(/duplicate/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
