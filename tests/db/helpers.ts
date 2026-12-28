// Shared fixtures for the database tests. Ids are UUID-shaped so userDataDir and the uploads checks accept them.
import type { Db } from "../../src/lib/db/connection";
import { insertUser } from "../../src/lib/db/repositories/users";
import type { User } from "../../src/lib/auth/userStore";

export const ulid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export function user(db: Db, n: number, role: "admin" | "learner" = "learner", group: string | null = null): string {
  const u: User = {
    id: ulid(n), email: `user${n}@example.io`, name: `User ${n}`, passwordHash: "hash", role, status: "approved",
    group, isDemo: false, createdAt: "2026-01-01T00:00:00.000Z", lastSignInAt: null,
    profile: { ageBand: "25-44", studyLevel: "self-taught", goal: "practice", dailyMinutes: 15, timezone: "UTC", reminders: false },
  };
  insertUser(db, u);
  return u.id;
}

export const count = (db: Db, table: string): number =>
  (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n; // table names are fixed in the tests
