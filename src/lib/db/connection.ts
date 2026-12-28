// The one SQLite connection for the app (decision D7: a single writer process). Only src/lib/db/ opens it.
// MMA_DB_FILE overrides the file (tests use a temp file). MMA_STORE=sqlite switches the app's data access; default json.
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { DATA_DIR } from "../apiPaths";
import { migrate } from "./migrate";

export type Db = Database.Database;

export const sqliteStore = (): boolean => process.env.MMA_STORE === "sqlite";

// Runs fn in one SQLite transaction when the flag is on; otherwise runs it directly (JSON writes are file-level).
export function inTransaction<T>(fn: () => T): T {
  return sqliteStore() ? getDb().transaction(fn)() : fn();
}

export function dbFile(): string {
  return process.env.MMA_DB_FILE ?? path.join(DATA_DIR, "mma.sqlite");
}

export function openDatabase(file: string): Db {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  // foreign_keys is per connection and cannot change inside a transaction, so it is set here, before any write.
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.pragma("trusted_schema = OFF");
  if (file !== ":memory:") {
    db.pragma("journal_mode = WAL");
    db.pragma("synchronous = NORMAL");
    if (fs.existsSync(file)) fs.chmodSync(file, 0o600); // password hashes live here
  }
  return db;
}

type Cached = { file: string; db: Db };
const cache = globalThis as unknown as { __mmaDb?: Cached };

// Opens and migrates the app database once per file. Switching MMA_DB_FILE reopens the new file.
export function getDb(): Db {
  const file = dbFile();
  if (cache.__mmaDb?.file !== file) {
    cache.__mmaDb?.db.close();
    const db = openDatabase(file);
    migrate(db, { backupDir: path.join(path.dirname(file), "backups") });
    cache.__mmaDb = { file, db };
  }
  return cache.__mmaDb.db;
}

export function closeDb(): void {
  cache.__mmaDb?.db.close();
  cache.__mmaDb = undefined;
}
