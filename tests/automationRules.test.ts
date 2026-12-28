// Admin automation rules: list, create, patch. Temp SQLite database only; the caller's role is mocked per test.
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb } from "../src/lib/db/connection";
import { tempDir } from "./support/tempDb";
import { params, reqJson } from "./support/accounts";

let caller: "admin" | "learner" = "admin";
vi.mock("@/lib/auth/guard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/guard")>();
  const { NextResponse: R } = await import("next/server");
  return {
    ...actual,
    requireAdmin: vi.fn(async () => (caller === "admin"
      ? { user: { id: "admin-1", role: "admin" } }
      : R.json({ error: "Admin area: ask the administrator for access." }, { status: 403 }))),
  };
});

import { GET, POST } from "@/app/api/admin/automations/route";
import { PATCH } from "@/app/api/admin/automations/[id]/route";

const saved = { store: process.env.MMA_STORE, file: process.env.MMA_DB_FILE };
let dir = "";

beforeEach(() => {
  closeDb();
  dir = tempDir("mma-automations-");
  process.env.MMA_STORE = "sqlite";
  process.env.MMA_DB_FILE = path.join(dir, "mma.sqlite");
  caller = "admin";
});

afterEach(() => {
  closeDb();
  process.env.MMA_STORE = saved.store;
  process.env.MMA_DB_FILE = saved.file;
  fs.rmSync(dir, { recursive: true, force: true });
});

const RULE = { name: "Welcome", trigger: "lead_created", audience: "demo_leads", delayMinutes: 120, title: "Hello", body: "Thanks for joining.", enabled: true };
const url = "http://localhost/api/admin/automations";

async function create(overrides: Record<string, unknown> = {}) {
  const res = await POST(reqJson("/api/admin/automations", "POST", { ...RULE, ...overrides }));
  return { res, body: await res.json() };
}

describe("GET /api/admin/automations", () => {
  it("admin gets 200 and an empty list to start", async () => {
    const res = await GET(new Request(url));
    expect(res.status).toBe(200);
    expect((await res.json()).rules).toEqual([]);
  });

  it("learner gets 403", async () => {
    caller = "learner";
    const res = await GET(new Request(url));
    expect(res.status).toBe(403);
  });
});

describe("POST /api/admin/automations", () => {
  it("admin gets 201 with the stored rule", async () => {
    const { res, body } = await create();
    expect(res.status).toBe(201);
    expect(body.rule).toMatchObject({ name: "Welcome", trigger: "lead_created", audience: "demo_leads", delayMinutes: 120, enabled: true });
    expect(typeof body.rule.id).toBe("string");
    const list = await (await GET(new Request(url))).json();
    expect(list.rules).toHaveLength(1);
  });

  it("learner gets 403 and nothing is stored", async () => {
    caller = "learner";
    const res = await POST(reqJson("/api/admin/automations", "POST", RULE));
    expect(res.status).toBe(403);
    caller = "admin";
    expect((await (await GET(new Request(url))).json()).rules).toEqual([]);
  });

  it("bad fields get 422 with a fields map", async () => {
    const { res, body } = await create({ audience: "everyone", delayMinutes: -5, title: "" });
    expect(res.status).toBe(422);
    expect(body.fields).toHaveProperty("audience");
    expect(body.fields).toHaveProperty("delayMinutes");
    expect(body.fields).toHaveProperty("title");
  });

  it("non-object JSON gets 422", async () => {
    const res = await POST(reqJson("/api/admin/automations", "POST", "[1,2]"));
    expect(res.status).toBe(422);
    expect((await res.json()).fields).toHaveProperty("form");
  });
});

describe("PATCH /api/admin/automations/:id", () => {
  it("persists a change to the rule", async () => {
    const { body: created } = await create();
    const id = created.rule.id as string;
    const res = await PATCH(reqJson(`/api/admin/automations/${id}`, "PATCH", { enabled: false, delayMinutes: 0 }), params({ id }));
    expect(res.status).toBe(200);
    const updated = (await res.json()).rule;
    expect(updated).toMatchObject({ id, enabled: false, delayMinutes: 0, name: "Welcome" });
    const list = (await (await GET(new Request(url))).json()).rules;
    expect(list[0]).toMatchObject({ enabled: false, delayMinutes: 0 });
  });

  it("a patch that breaks the rule gets 422 and changes nothing", async () => {
    const { body: created } = await create();
    const id = created.rule.id as string;
    const res = await PATCH(reqJson(`/api/admin/automations/${id}`, "PATCH", { title: "" }), params({ id }));
    expect(res.status).toBe(422);
    expect((await res.json()).fields).toHaveProperty("title");
    const list = (await (await GET(new Request(url))).json()).rules;
    expect(list[0].title).toBe("Hello");
  });

  it("unknown id gets 404", async () => {
    const id = "11111111-2222-4333-8444-555555555555";
    const res = await PATCH(reqJson(`/api/admin/automations/${id}`, "PATCH", { enabled: false }), params({ id }));
    expect(res.status).toBe(404);
  });

  it("bad UUID gets 404", async () => {
    const res = await PATCH(reqJson("/api/admin/automations/not-a-uuid", "PATCH", { enabled: false }), params({ id: "not-a-uuid" }));
    expect(res.status).toBe(404);
  });

  it("learner gets 403", async () => {
    const { body: created } = await create();
    const id = created.rule.id as string;
    caller = "learner";
    const res = await PATCH(reqJson(`/api/admin/automations/${id}`, "PATCH", { enabled: false }), params({ id }));
    expect(res.status).toBe(403);
  });
});
