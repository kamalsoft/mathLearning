// Sign out everywhere (SQLite): removes only the target user's sessions. Temp databases only.
import { afterEach, describe, expect, it } from "vitest";
import * as sessions from "../../src/lib/db/repositories/sessions";
import { openTempDb, type TempDb } from "../support/tempDb";
import { user as seedUser } from "./helpers";

let t: TempDb | null = null;
afterEach(() => { t?.close(); t = null; });

describe("sessions (SQLite)", () => {
  it("deleteSessionsForUser removes that user's sessions and leaves the others", () => {
    t = openTempDb();
    const a = seedUser(t.db, 1);
    const b = seedUser(t.db, 2);
    const later = "2099-01-01T00:00:00.000Z";
    sessions.insertSession(t.db, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", a, "2026-01-01T00:00:00.000Z", later);
    sessions.insertSession(t.db, "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", a, "2026-01-01T00:00:00.000Z", later);
    sessions.insertSession(t.db, "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc", b, "2026-01-01T00:00:00.000Z", later);
    expect(sessions.deleteSessionsForUser(t.db, a)).toBe(2);
    expect(sessions.findSession(t.db, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toBeUndefined();
    expect(sessions.findSession(t.db, "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb")).toBeUndefined();
    expect(sessions.findSession(t.db, "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc")?.userId).toBe(b);
  });
});
