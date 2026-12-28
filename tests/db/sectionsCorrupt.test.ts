// A corrupt learner_state.sections_json must surface as StateFileError (route: 500), never as an uncaught parse error.
import { afterEach, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { initialState } from "../../src/lib/state";
import { StateFileError } from "../../src/lib/atomicJson";
import { getLearnerState, saveLearnerState } from "../../src/lib/db/repositories/learnerState";
import { openTempDb, type TempDb } from "../support/tempDb";
import { ulid, user } from "./helpers";

const env = vi.hoisted(() => ({ userDir: "", userId: "" }));

vi.mock("@/lib/auth/guard", async () => {
  const { NextResponse } = await import("next/server");
  return {
    requireSection: async () => (env.userDir ? { user: { id: env.userId, role: "learner", isDemo: false }, userDir: env.userDir } : NextResponse.json({ error: "no" }, { status: 401 })),
  };
});

let t: TempDb | null = null;
afterEach(() => {
  t?.close();
  t = null;
  delete (globalThis as unknown as { __mmaDb?: unknown }).__mmaDb;
  delete process.env.MMA_STORE;
  delete process.env.MMA_DB_FILE;
});

// Saves a valid learner row, then overwrites sections_json with the raw text under test.
function setup(raw: string): string {
  t = openTempDb();
  const uid = user(t.db, 7);
  saveLearnerState(t.db, uid, { ...initialState(new Date("2026-01-01T00:00:00Z"), uid), updatedAt: "2026-01-02T00:00:00.000Z" });
  t.db.prepare("UPDATE learner_state SET sections_json = ? WHERE user_id = ?").run(raw, uid);
  return uid;
}

describe("corrupt sections_json", () => {
  it("unparseable JSON throws StateFileError from getLearnerState", () => {
    const uid = setup("{bad");
    expect(() => getLearnerState(t!.db, uid)).toThrow(StateFileError);
  });

  it("overrides that is not an array throws StateFileError", () => {
    const uid = setup(JSON.stringify({ overrides: "stage1" }));
    expect(() => getLearnerState(t!.db, uid)).toThrow(StateFileError);
  });

  it("a JSON value that is not an object throws StateFileError", () => {
    const uid = setup("[1,2]");
    expect(() => getLearnerState(t!.db, uid)).toThrow(StateFileError);
  });

  it("the state route returns 500 for corrupt sections_json, not an uncaught throw", async () => {
    const uid = setup("{bad");
    process.env.MMA_STORE = "sqlite";
    process.env.MMA_DB_FILE = t!.file;
    env.userId = uid;
    env.userDir = path.join(t!.dir, "users", uid);
    const { GET } = await import("../../src/app/api/state/route");
    const res = await GET(new Request("http://localhost/api/state"));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "state file unreadable" });
  });
});
