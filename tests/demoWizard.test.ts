// PUT /api/demo/lead (kept for existing demo sessions) saves fields step by step into one lead row per demo user.
// SQLite and data directories are temp only; the real data/ folder is never touched.
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "../src/lib/db/connection";
import { tempDir } from "./support/tempDb";

const dir = tempDir("mma-demo-wizard-");
const saved = { store: process.env.MMA_STORE, file: process.env.MMA_DB_FILE };
process.env.MMA_STORE = "sqlite";
process.env.MMA_DB_FILE = path.join(dir, "mma.sqlite");

const caller = vi.hoisted(() => ({ isDemo: true, id: "demo-user-1" }));

vi.mock("@/lib/auth/guard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/guard")>();
  const { NextResponse } = await import("next/server");
  return {
    ...actual,
    requireUser: async () => (caller.id
      ? { user: { id: caller.id, isDemo: caller.isDemo, role: "learner" }, userDir: "" }
      : NextResponse.json({ error: "Sign in required" }, { status: 401 })),
  };
});

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const p = await import("node:path");
  const f = await import("node:fs");
  const os = await import("node:os");
  const root = f.mkdtempSync(p.join(os.tmpdir(), "demo-wizard-data-"));
  return { ...actual, DATA_DIR: root, userDataDir: (id: string) => p.join(root, "users", id) };
});

const { PUT } = await import("../src/app/api/demo/lead/route");

const put = (body: unknown) =>
  PUT(new Request("http://test/api/demo/lead", {
    method: "PUT", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body),
  }));

const rowsFor = (userId: string) =>
  getDb().prepare("SELECT name, email, phone, willingness, marketing_consent FROM leads WHERE demo_user_id = ?").all(userId) as {
    name: string; email: string; phone: string | null; willingness: string; marketing_consent: number;
  }[];

beforeAll(() => { getDb(); });
beforeEach(() => { caller.isDemo = true; caller.id = "demo-user-1"; });
afterAll(() => {
  closeDb();
  if (saved.store === undefined) delete process.env.MMA_STORE; else process.env.MMA_STORE = saved.store;
  if (saved.file === undefined) delete process.env.MMA_DB_FILE; else process.env.MMA_DB_FILE = saved.file;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("PUT /api/demo/lead", () => {
  it("saves step 1 and then step 2 into one row that has both", async () => {
    const r1 = await put({ name: "Asha Verma", email: "Asha@Example.com" });
    expect(r1.status).toBe(200);
    expect(await r1.json()).toEqual({ ok: true, saved: ["name", "email"] });
    const r2 = await put({ phone: "+91 98765 43210", willingness: "one_month" });
    expect(r2.status).toBe(200);
    expect(await r2.json()).toEqual({ ok: true, saved: ["phone", "willingness"] });
    expect(rowsFor("demo-user-1")).toEqual([
      { name: "Asha Verma", email: "asha@example.com", phone: "+919876543210", willingness: "one_month", marketing_consent: 0 },
    ]);
  });

  it("keeps earlier fields when a later step sends only some fields, and records consent", async () => {
    caller.id = "demo-user-2";
    await put({ name: "Ben", email: "ben@example.com" });
    const res = await put({ marketingConsent: true });
    expect(res.status).toBe(200);
    expect(rowsFor("demo-user-2")).toEqual([
      { name: "Ben", email: "ben@example.com", phone: null, willingness: "exploring", marketing_consent: 1 },
    ]);
  });

  it("never creates a second row for the same demo user", async () => {
    caller.id = "demo-user-3";
    await put({ name: "Chen", email: "chen@example.com" });
    await put({ name: "Chen Li" });
    await put({ marketingConsent: false });
    await put({ phone: "" });
    expect(rowsFor("demo-user-3")).toHaveLength(1);
    expect(rowsFor("demo-user-3")[0]).toMatchObject({ name: "Chen Li", email: "chen@example.com", phone: null });
  });

  it("gives 403 to a signed-in user who is not a demo visitor and writes nothing", async () => {
    caller.isDemo = false;
    caller.id = "learner-1";
    const res = await put({ name: "Dana", email: "dana@example.com" });
    expect(res.status).toBe(403);
    expect(rowsFor("learner-1")).toHaveLength(0);
  });

  it("gives 422 with field errors for an invalid email and saves nothing", async () => {
    caller.id = "demo-user-4";
    const res = await put({ name: "Eli", email: "not-an-email" });
    expect(res.status).toBe(422);
    expect((await res.json()).fields).toHaveProperty("email");
    expect(rowsFor("demo-user-4")).toHaveLength(0);
  });

  it("gives 422 for a first save without a name or email, because the row cannot exist without them", async () => {
    caller.id = "demo-user-5";
    const res = await put({ phone: "5551234567" });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ fields: { name: expect.any(String), email: expect.any(String) } });
    expect(rowsFor("demo-user-5")).toHaveLength(0);
  });

  it("gives 422 for a body that is not JSON", async () => {
    const res = await put("{not json");
    expect(res.status).toBe(422);
  });
});
