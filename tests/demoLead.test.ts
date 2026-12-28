// Demo lead capture on POST /api/auth/demo: validation, saved lead linked to the demo account, no-body compatibility.
// SQLite and data directories are temp only; the real data/ folder is never touched.
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "../src/lib/db/connection";
import { listLeads } from "../src/lib/db/repositories/leads";
import { tempDir } from "./support/tempDb";

const dir = tempDir("mma-demo-lead-");
const saved = { store: process.env.MMA_STORE, file: process.env.MMA_DB_FILE };
process.env.MMA_STORE = "sqlite";
process.env.MMA_DB_FILE = path.join(dir, "mma.sqlite");

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const p = await import("node:path");
  const f = await import("node:fs");
  const os = await import("node:os");
  const root = f.mkdtempSync(p.join(os.tmpdir(), "demo-lead-data-"));
  return { ...actual, DATA_DIR: root, userDataDir: (id: string) => p.join(root, "users", id) };
});

const { POST } = await import("../src/app/api/auth/demo/route");

const post = (body?: string) =>
  POST(new Request("http://test/api/auth/demo", { method: "POST", headers: body ? { "content-type": "application/json" } : {}, body }));

const good = {
  name: "Asha Verma", email: "asha@example.com", phone: "", willingness: "one_month", marketingConsent: true,
};

beforeAll(() => { getDb(); });
afterAll(() => {
  closeDb();
  if (saved.store === undefined) delete process.env.MMA_STORE; else process.env.MMA_STORE = saved.store;
  if (saved.file === undefined) delete process.env.MMA_DB_FILE; else process.env.MMA_DB_FILE = saved.file;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("POST /api/auth/demo with a lead", () => {
  it("still starts a demo with no body and saves no lead", async () => {
    const before = listLeads(getDb(), { limit: 100, offset: 0 }).length;
    const res = await post();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user.isDemo).toBe(true);
    expect(listLeads(getDb(), { limit: 100, offset: 0 }).length).toBe(before);
  });

  it("answers 422 with field errors for a bad body and creates no demo account", async () => {
    const before = listLeads(getDb(), { limit: 100, offset: 0 }).length;
    const res = await post(JSON.stringify({ ...good, email: "not-an-email", willingness: "someday" }));
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(Object.keys(body.fields).length).toBeGreaterThan(0);
    expect(listLeads(getDb(), { limit: 100, offset: 0 }).length).toBe(before);
  });

  it("answers 422 for a body that is not JSON", async () => {
    const res = await post("{not json");
    expect(res.status).toBe(422);
  });

  it("creates the demo and saves the lead linked to the new demo user", async () => {
    const res = await post(JSON.stringify(good));
    expect(res.status).toBe(200);
    const { user } = await res.json();
    const saved = listLeads(getDb(), { limit: 100, offset: 0 }).find((l) => l.demoUserId === user.id);
    expect(saved).toBeDefined();
    expect(saved).toMatchObject({ name: "Asha Verma", email: "asha@example.com", willingness: "one_month", marketingConsent: true, source: "demo" });
    expect(saved?.phone ?? null).toBeNull();
  });
});
