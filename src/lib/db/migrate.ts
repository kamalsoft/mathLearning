// Forward-only migration runner. Applies pending NNN_name.sql files in order, each in its own IMMEDIATE transaction.
// Before each pending migration (on a non-empty database) it writes a VACUUM INTO backup and checks it with quick_check.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type { Db } from "./connection";

export const MIGRATIONS_DIR = path.join(process.cwd(), "src", "lib", "db", "migrations");
export const BACKUPS_KEEP = 14; // decision D6
const BACKUP_NAME = /^\d{8}-\d{6}-before-\d{3}\.sqlite$/;
const NEEDS_FK_OFF = /^-- runner: foreign_keys=off$/m; // opt-in header line for table rebuilds (see 008)

export class MigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MigrationError";
  }
}

export interface MigrationFile { version: number; name: string; sql: string; checksum: string }

const sha256 = (text: string) => crypto.createHash("sha256").update(text).digest("hex");

export function listMigrations(dir: string = MIGRATIONS_DIR): MigrationFile[] {
  const files = fs.readdirSync(dir).filter((f) => /^\d{3}_[a-z0-9_]+\.sql$/.test(f)).sort();
  const migrations = files.map((f) => {
    const sql = fs.readFileSync(path.join(dir, f), "utf8");
    return { version: Number(f.slice(0, 3)), name: f.slice(4, -4), sql, checksum: sha256(sql) };
  });
  const versions = migrations.map((m) => m.version);
  if (new Set(versions).size !== versions.length) throw new MigrationError("duplicate migration number");
  return migrations;
}

// Local compact UTC stamp: 20261228-101530. Sorts lexically in time order.
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);

function pruneBackups(dir: string): void {
  const kept = fs.readdirSync(dir).filter((f) => BACKUP_NAME.test(f)).sort().reverse();
  for (const old of kept.slice(BACKUPS_KEEP)) fs.rmSync(path.join(dir, old), { force: true });
}

// VACUUM INTO writes a consistent copy even with WAL. The copy is opened and checked before the migration runs.
function backupBefore(db: Db, dir: string, version: number, now: Date): string {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${stamp(now)}-before-${String(version).padStart(3, "0")}.sqlite`);
  db.prepare("VACUUM INTO ?").run(file);
  fs.chmodSync(file, 0o600);
  const copy = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const result = copy.pragma("quick_check", { simple: true });
    if (result !== "ok") throw new MigrationError(`backup ${path.basename(file)} failed quick_check: ${String(result)}`);
  } finally {
    copy.close();
  }
  pruneBackups(dir);
  return file;
}

export interface MigrateOptions { backupDir: string; dir?: string; now?: Date }
export interface MigrateResult { applied: string[]; backups: string[] }

export function migrate(db: Db, opts: MigrateOptions): MigrateResult {
  const now = opts.now ?? new Date();
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL, applied_at TEXT NOT NULL)");
  const all = listMigrations(opts.dir);
  const applied = new Map<number, { name: string; checksum: string }>(
    (db.prepare("SELECT version, name, checksum FROM schema_migrations").all() as { version: number; name: string; checksum: string }[])
      .map((r) => [r.version, { name: r.name, checksum: r.checksum }]),
  );

  for (const [version, row] of applied) {
    const m = all.find((x) => x.version === version);
    if (!m) throw new MigrationError(`applied migration ${version} is missing from disk`);
    if (m.checksum !== row.checksum) throw new MigrationError(`applied migration ${version} was edited; add a new migration instead`);
  }

  // A database with no applied migration at the start of the run has nothing to lose, so the whole run is not backed up.
  const hadApplied = applied.size > 0;
  const pending = all.filter((m) => !applied.has(m.version));
  const backups: string[] = [];
  const record = db.prepare("INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)");

  for (const m of pending) {
    if (hadApplied) backups.push(backupBefore(db, opts.backupDir, m.version, now));
    // A table rebuild (008) drops a parent table: with foreign keys on, that DROP cascades into every child row.
    // foreign_keys cannot change inside a transaction, so it is switched off here and checked before commit.
    const fkOff = NEEDS_FK_OFF.test(m.sql);
    if (fkOff) db.pragma("foreign_keys = OFF");
    try {
      db.transaction(() => {
        db.exec(m.sql);
        if (fkOff && (db.pragma("foreign_key_check") as unknown[]).length > 0) throw new MigrationError(`migration ${m.version} left foreign key violations`);
        record.run(m.version, m.name, m.checksum, now.toISOString());
      }).immediate();
    } finally {
      if (fkOff) db.pragma("foreign_keys = ON");
    }
  }

  const check = db.pragma("quick_check", { simple: true });
  if (check !== "ok") throw new MigrationError(`database failed quick_check after migrating: ${String(check)}`);
  return { applied: pending.map((m) => `${String(m.version).padStart(3, "0")}_${m.name}`), backups };
}
