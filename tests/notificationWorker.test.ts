// Automation worker: consent, delay, once-only in-app delivery, email/SMS failed, and the admin-only run route.
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb, type Db } from "@/lib/db/connection";
import { insertUser } from "@/lib/db/repositories/users";
import { insertLead, type LeadRecord } from "@/lib/db/repositories/leads";
import { findRule, insertRule, listOutbox, type RuleRecord } from "@/lib/db/repositories/notifications";
import { deliverDue, planRule } from "@/lib/notificationWorker";
import { requireAdmin } from "@/lib/auth/guard";
import { POST as runAutomations } from "@/app/api/admin/automations/run/route";

vi.mock("@/lib/auth/guard", () => ({ requireAdmin: vi.fn() }));

const PROFILE = { ageBand: "25-44" as const, studyLevel: "professional" as const, goal: "", dailyMinutes: 15, timezone: "UTC", reminders: false };
const NOW = new Date("2026-06-01T10:00:00.000Z");
let dir = "";

// Stores the rule first (outbox rows reference it), then plans it.
const planWith = (db: Db, r: RuleRecord, now: Date) => {
  if (!findRule(db, r.id)) insertRule(db, r);
  return planRule(db, r, now);
};

// Account and lead ids are 36-character UUIDs in the schema; short test names are padded to that length.
const pid = (s: string) => s.padEnd(36, "0");
const user = (id: string, o: { role?: "admin" | "learner"; status?: "approved" | "pending"; isDemo?: boolean } = {}) => ({
  id: pid(id), email: `${id}@example.test`, name: id, passwordHash: "x", role: o.role ?? "learner", profile: PROFILE,
  createdAt: NOW.toISOString(), status: o.status ?? "approved", group: null, isDemo: o.isDemo ?? false,
});
const lead = (id: string, consent: boolean, phone: string | null = null): LeadRecord => ({
  id: pid(id), name: id, email: `${id}@example.test`, phone, willingness: "now", marketingConsent: consent, source: "demo", demoUserId: null, createdAt: NOW.toISOString(),
});
const rule = (o: Partial<RuleRecord> = {}): RuleRecord => ({
  id: "r1", name: "Offer", trigger: "manual", audience: "all_leads", delayMinutes: 0, title: "Offer", body: "Join us",
  enabled: true, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), ...o,
});

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "notif-worker-"));
  process.env.MMA_STORE = "sqlite";
  process.env.MMA_DB_FILE = path.join(dir, "mma.sqlite");
  const db = getDb();
  insertUser(db, user("admin1", { role: "admin" }));
  insertUser(db, user("learner1"));
  insertUser(db, user("pending1", { status: "pending" }));
  insertUser(db, user("demo1", { isDemo: true }));
});

afterEach(() => {
  closeDb();
  delete process.env.MMA_STORE;
  delete process.env.MMA_DB_FILE;
  rmSync(dir, { recursive: true, force: true });
  vi.mocked(requireAdmin).mockReset();
});

describe("planRule", () => {
  it("respects marketing consent: only consenting leads get email, and SMS only with a phone", () => {
    const db = getDb();
    insertLead(db, lead("yes", true, "07700900123"));
    insertLead(db, lead("no", false, "07700900999"));
    planWith(db, rule({ audience: "demo_leads" }), NOW);
    const rows = listOutbox(db, { limit: 100 });
    expect(rows.map((r) => `${r.recipientId}:${r.channel}`).sort()).toEqual([`${pid("yes")}:email`, `${pid("yes")}:sms`]);
  });

  it("writes in-app rows only for approved, non-demo learners", () => {
    const db = getDb();
    planWith(db, rule({ id: "r2", audience: "registered" }), NOW);
    expect(listOutbox(db, { limit: 100 }).map((r) => r.recipientId)).toEqual([pid("learner1")]);
  });

  it("sets due_at from the delay and does not duplicate on a repeat run", () => {
    const db = getDb();
    planWith(db, rule({ id: "r3", audience: "registered", delayMinutes: 30 }), NOW);
    planWith(db, rule({ id: "r3", audience: "registered", delayMinutes: 30 }), NOW);
    const rows = listOutbox(db, { limit: 100 });
    expect(rows).toHaveLength(1);
    expect(rows[0].dueAt).toBe(new Date(NOW.getTime() + 30 * 60_000).toISOString());
  });
});

describe("deliverDue", () => {
  it("does not deliver before due_at, then delivers in-app once", async () => {
    const db = getDb();
    planWith(db, rule({ id: "r4", audience: "registered", delayMinutes: 30 }), NOW);
    expect(await deliverDue(NOW, pid("admin1"), db)).toEqual({ sent: 0, failed: 0 });
    const later = new Date(NOW.getTime() + 31 * 60_000);
    expect(await deliverDue(later, pid("admin1"), db)).toEqual({ sent: 1, failed: 0 });
    expect(await deliverDue(later, pid("admin1"), db)).toEqual({ sent: 0, failed: 0 });
    expect(listOutbox(db, { status: "sent", limit: 10 })).toHaveLength(1);
  });

  it("marks email and SMS rows failed (no provider yet)", async () => {
    const db = getDb();
    insertLead(db, lead("yes", true, "07700900123"));
    planWith(db, rule({ id: "r5", audience: "demo_leads" }), NOW);
    expect(await deliverDue(NOW, pid("admin1"), db)).toEqual({ sent: 0, failed: 2 });
    expect(listOutbox(db, { status: "failed", limit: 10 }).map((r) => r.channel).sort()).toEqual(["email", "sms"]);
  });
});

describe("POST /api/admin/automations/run", () => {
  const req = () => new Request("http://localhost/api/admin/automations/run", { method: "POST" });

  it("returns 200 with counts for an admin", async () => {
    vi.mocked(requireAdmin).mockResolvedValueOnce({ user: user("admin1", { role: "admin" }) as never, userDir: "" });
    insertRule(getDb(), rule({ id: "m1", audience: "registered", trigger: "manual" }));
    const res = await runAutomations(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ planned: 1, sent: 1, failed: 0 });
  });

  it("returns 403 for a learner", async () => {
    vi.mocked(requireAdmin).mockResolvedValueOnce(NextResponse.json({ error: "Admins only" }, { status: 403 }));
    const res = await runAutomations(req());
    expect(res.status).toBe(403);
  });
});
