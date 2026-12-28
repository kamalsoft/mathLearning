// Learner groups (decision D4: a table, so messages and users can reference it by foreign key).
import type { Db } from "../connection";

export function listGroups(db: Db): string[] {
  return (db.prepare("SELECT name FROM groups ORDER BY name").all() as { name: string }[]).map((r) => r.name);
}

export function ensureGroup(db: Db, name: string): void {
  db.prepare("INSERT OR IGNORE INTO groups (name) VALUES (?)").run(name);
}
