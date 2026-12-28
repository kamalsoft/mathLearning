// GET /api/admin/leads: admin-only, validates the query, caps pageSize at 100. Temp SQLite database only.
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "../src/lib/db/connection";
import { insertLead, type LeadRecord } from "../src/lib/db/repositories/leads";
import { tempDir } from "./support/tempDb";

// The real requireAdmin needs a signed-in account; here the caller's role is set per test.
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

import { GET } from "@/app/api/admin/leads/route";

const saved = { store: process.env.MMA_STORE, file: process.env.MMA_DB_FILE };
let dir = "";

beforeEach(() => {
  closeDb();
  dir = tempDir("mma-leads-");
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

function seed(n: number) {
  const db = getDb();
  for (let i = 0; i < n; i++) {
    const lead: LeadRecord = {
      id: `lead-${String(i).padStart(3, "0")}`, name: `Visitor ${i}`, email: `visitor${i}@example.com`, phone: null,
      willingness: "exploring", marketingConsent: false, source: "demo", demoUserId: null,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
    };
    insertLead(db, lead);
  }
}

const get = (qs = "") => GET(new Request(`http://localhost/api/admin/leads${qs}`));

describe("GET /api/admin/leads", () => {
  it("admin gets a page of demo leads with totals", async () => {
    seed(3);
    const res = await get("?segment=demo&page=1&pageSize=2");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(3);
    expect(body.matched).toBe(3);
    expect(body.leads).toHaveLength(2);
    expect(body.leads[0]).not.toHaveProperty("demoUserId");
  });

  it("a learner is refused with 403 and sees no leads", async () => {
    seed(2);
    caller = "learner";
    const res = await get("?segment=demo");
    expect(res.status).toBe(403);
    expect(await res.json()).not.toHaveProperty("leads");
  });

  it("rejects a bad segment with 422", async () => {
    const res = await get("?segment=registered");
    expect(res.status).toBe(422);
    expect((await res.json()).fields).toHaveProperty("segment");
  });

  it("rejects bad willingness, page and pageSize values with 422", async () => {
    expect((await get("?willingness=maybe")).status).toBe(422);
    expect((await get("?page=0")).status).toBe(422);
    expect((await get("?page=abc")).status).toBe(422);
    expect((await get("?pageSize=0")).status).toBe(422);
    expect((await get("?pageSize=ten")).status).toBe(422);
  });

  it("caps pageSize at 100", async () => {
    seed(120);
    const body = await (await get("?pageSize=500")).json();
    expect(body.pageSize).toBe(100);
    expect(body.leads).toHaveLength(100);
    expect(body.total).toBe(120);
  });

  it("pages through results without overlap", async () => {
    seed(7);
    const first = await (await get("?pageSize=5&page=1")).json();
    const second = await (await get("?pageSize=5&page=2")).json();
    expect(first.leads).toHaveLength(5);
    expect(second.leads).toHaveLength(2);
    const ids = new Set([...first.leads, ...second.leads].map((l: { id: string }) => l.id));
    expect(ids.size).toBe(7);
  });
});
