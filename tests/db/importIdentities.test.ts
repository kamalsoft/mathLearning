// Importer rules for user_identities: bad rows reject, a conflicting owner rejects, a re-import writes an identity once.
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { importJson, ImportError } from "../../src/lib/db/importJson";
import { tableCounts } from "../../src/lib/db/repositories/counts";
import { findUserByIdentity, insertIdentity } from "../../src/lib/db/repositories/users";
import { openTempDb, tempDir, type TempDb } from "../support/tempDb";
import { count, ulid, user } from "./helpers";

let t: TempDb | null = null;
let src: string | null = null;
afterEach(() => {
  t?.close(); t = null;
  if (src) fs.rmSync(src, { recursive: true, force: true });
  src = null;
});

const NOW = new Date("2026-06-01T00:00:00.000Z");
const ADMIN = ulid(1);
const LEARNER = ulid(2);
const profile = { ageBand: "25-44", studyLevel: "self-taught", goal: "practice", dailyMinutes: 15, timezone: "UTC", reminders: false };

interface Ident { provider: string; providerUserId: string }
const account = (id: string, email: string, role: "admin" | "learner", identities?: Ident[], name = email.split("@")[0]) => ({
  id, email, name, passwordHash: "h", role, profile, createdAt: "2026-05-01T00:00:00.000Z",
  status: "approved", group: null, isDemo: false, lastSignInAt: null, ...(identities ? { identities } : {}),
});

function writeUsers(dir: string, users: unknown[]): void {
  fs.writeFileSync(path.join(dir, "users.json"), JSON.stringify({ schemaVersion: 1, users }, null, 2));
}

function runExpectingError(db: TempDb["db"], dir: string): ImportError {
  try { importJson(db, { sourceDir: dir, now: NOW }); } catch (e) { if (e instanceof ImportError) return e; throw e; }
  throw new Error("expected ImportError");
}

describe("importer: user_identities", () => {
  it("reports a bad provider as a reject and writes nothing (no silent skip)", () => {
    t = openTempDb(); src = tempDir("mma-src-");
    writeUsers(src, [account(ADMIN, "admin@example.io", "admin", [{ provider: "apple", providerUserId: "1" }])]);
    const err = runExpectingError(t.db, src);
    expect(err.report.rejects).toEqual([expect.objectContaining({ file: "users.json", id: "#0", reason: "invalid user record" })]);
    expect(tableCounts(t.db).users).toBe(0);
    expect(tableCounts(t.db).user_identities).toBe(0);
  });

  it("reports an identity already owned by another user as a reject, not a silent skip", () => {
    t = openTempDb(); src = tempDir("mma-src-");
    writeUsers(src, [
      account(ADMIN, "admin@example.io", "admin", [{ provider: "google", providerUserId: "777" }]),
      account(LEARNER, "learner@example.io", "learner", [{ provider: "google", providerUserId: "777" }]),
    ]);
    const err = runExpectingError(t.db, src);
    expect(err.report.rejects).toEqual([expect.objectContaining({ file: "users.json", id: LEARNER })]);
    expect(err.report.rejects[0].reason).toMatch(/UNIQUE/);
    expect(tableCounts(t.db).users).toBe(0);
  });

  it("a re-import that adds an identity to an existing user writes it exactly once", () => {
    t = openTempDb(); src = tempDir("mma-src-");
    writeUsers(src, [account(ADMIN, "admin@example.io", "admin"), account(LEARNER, "learner@example.io", "learner")]);
    expect(importJson(t.db, { sourceDir: src, now: NOW }).rejects).toEqual([]);

    writeUsers(src, [account(ADMIN, "admin@example.io", "admin"), account(LEARNER, "learner@example.io", "learner", [{ provider: "github", providerUserId: "42" }])]);
    const second = importJson(t.db, { sourceDir: src, now: NOW });
    expect(second.rejects).toEqual([]);
    expect(second.mismatches).toEqual([]);
    expect(second.counts.user_identities).toBe(1);
    expect(findUserByIdentity(t.db, "github", "42")?.id).toBe(LEARNER);

    // Same identity again, with a changed name: the existing link is skipped, not duplicated or rejected.
    writeUsers(src, [account(ADMIN, "admin@example.io", "admin"), account(LEARNER, "learner@example.io", "learner", [{ provider: "github", providerUserId: "42" }], "Renamed")]);
    const third = importJson(t.db, { sourceDir: src, now: NOW });
    expect(third.rejects).toEqual([]);
    expect(third.mismatches).toEqual([]);
    expect(count(t.db, "user_identities")).toBe(1);
  });

  it("reconcile counts user_identities: a database row the JSON does not hold is a mismatch", () => {
    t = openTempDb(); src = tempDir("mma-src-");
    user(t.db, 99);
    insertIdentity(t.db, "google", "999", ulid(99));
    writeUsers(src, [account(ADMIN, "admin@example.io", "admin"), account(LEARNER, "learner@example.io", "learner", [{ provider: "github", providerUserId: "42" }])]);
    const err = runExpectingError(t.db, src);
    expect(err.report.counts.user_identities).toBe(2);
    expect(err.report.mismatches).toContain("user_identities: JSON 1, database 2");
    expect(count(t.db, "user_identities")).toBe(1);
  });
});
