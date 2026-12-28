// Test helper: a temp directory and an open, migrated SQLite database inside it. Never points at data/.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDatabase, type Db } from "../../src/lib/db/connection";
import { migrate } from "../../src/lib/db/migrate";

export interface TempDb { dir: string; file: string; db: Db; close: () => void }

export function tempDir(prefix = "mma-test-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function openTempDb(migrateIt = true): TempDb {
  const dir = tempDir();
  const file = path.join(dir, "mma.sqlite");
  const db = openDatabase(file);
  if (migrateIt) migrate(db, { backupDir: path.join(dir, "backups") });
  return { dir, file, db, close: () => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
