// One-off SQLite cut-over runner. Not in package.json and not part of the test suite.
// Run from the project root, one step at a time, stopping on the first failure:
//   MMA_CUTOVER_STEP=snapshot npx vitest run --config scripts/vitest.cutover.config.mts
//   MMA_CUTOVER_STEP=migrate  npx vitest run --config scripts/vitest.cutover.config.mts
//   MMA_CUTOVER_STEP=report   npx vitest run --config scripts/vitest.cutover.config.mts
//   MMA_CUTOVER_STEP=import   npx vitest run --config scripts/vitest.cutover.config.mts
// snapshot copies every top-level JSON file into data/backups/json-<stamp>/ and checks each copy by sha256.
// migrate creates data/mma.sqlite through the migration runner (refuses if the file already exists).
// report lists the tables and the schema_migrations rows. Nothing here moves or deletes a JSON file.
// import rereads the JSON into the first admin's rows (legacy mode). Run it after a failed first sign-up copy. Refuses without an admin.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../src/lib/db/connection";
import { migrate } from "../src/lib/db/migrate";
import { importJson, snapshotJson, type ImportReport } from "../src/lib/db/importJson";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data");
const BACKUPS = path.join(DATA, "backups");
const DB = path.join(DATA, "mma.sqlite");
const STEP = process.env.MMA_CUTOVER_STEP;

const sha256 = (file: string) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const jsonNames = () => fs.readdirSync(DATA).filter((f) => f.endsWith(".json")).sort();

describe("cut-over step", () => {
  it.runIf(STEP === "snapshot")("copies every JSON file and verifies each copy by sha256", () => {
    const names = jsonNames();
    expect(names.length).toBeGreaterThan(0);
    const dest = snapshotJson(DATA, BACKUPS, new Date());
    const lines = names.map((n) => {
      const original = sha256(path.join(DATA, n));
      const copy = sha256(path.join(dest, n));
      expect(copy, `${n} copy differs from original`).toBe(original);
      return `${original}  ${n}`;
    });
    expect(jsonNames()).toEqual(names); // no file added or removed in data/
    process.stdout.write(`SNAPSHOT ${dest}\n${lines.join("\n")}\n`);
  });

  it.runIf(STEP === "migrate")("creates data/mma.sqlite by running the migrations", () => {
    expect(fs.existsSync(DB), "data/mma.sqlite already exists; stop and report").toBe(false);
    const db = openDatabase(DB);
    try {
      const result = migrate(db, { backupDir: BACKUPS });
      process.stdout.write(`MIGRATED ${JSON.stringify(result.applied)} backups=${result.backups.length}\n`);
    } finally {
      db.close();
    }
  });

  it.runIf(STEP === "import")("imports the JSON into the first admin's rows (legacy mode; reads only)", () => {
    expect(fs.existsSync(DB), "data/mma.sqlite does not exist; run migrate first").toBe(true);
    const db = openDatabase(DB);
    try {
      const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at, rowid LIMIT 1").get() as { id: string } | undefined;
      if (!admin) throw new Error("no admin account yet; sign up the first admin, then rerun");
      let report: ImportReport;
      try {
        report = importJson(db, { sourceDir: DATA, legacyOwnerId: admin.id });
      } catch (err) {
        const failed = (err as { report?: ImportReport }).report;
        if (failed) process.stdout.write(`IMPORT FAILED ${JSON.stringify(failed)}\n`);
        throw err; // the transaction rolled back; nothing was written
      }
      process.stdout.write(`IMPORT ${JSON.stringify(report)}\n`);
    } finally {
      db.close();
    }
  });

  it.runIf(STEP === "report")("lists tables and applied migrations", () => {
    const db = openDatabase(DB);
    try {
      const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map((r) => r.name);
      const rows = db.prepare("SELECT version, name, applied_at FROM schema_migrations ORDER BY version").all();
      process.stdout.write(`TABLES ${tables.join(", ")}\nMIGRATIONS ${JSON.stringify(rows)}\n`);
    } finally {
      db.close();
    }
  });
});
