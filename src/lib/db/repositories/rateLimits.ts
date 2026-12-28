// Failed sign-in attempts per email. The table trigger keeps only the 15-minute window.
import type { Db } from "../connection";

export function countFailures(db: Db, key: string, sinceMs: number): number {
  return (db.prepare("SELECT count(*) AS n FROM rate_limits WHERE key = ? AND failed_at > ?").get(key, sinceMs) as { n: number }).n;
}

export function insertFailure(db: Db, key: string, atMs: number): void {
  db.prepare("INSERT INTO rate_limits (key, failed_at) VALUES (?, ?)").run(key, atMs);
}

export function clearFailures(db: Db, key: string): void {
  db.prepare("DELETE FROM rate_limits WHERE key = ?").run(key);
}
