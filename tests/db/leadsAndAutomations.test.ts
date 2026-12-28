// Migration 009: leads that outlive the demo account, notification rules, the outbox, and the pure validators. Temp DB only.
import { afterEach, describe, expect, it } from "vitest";
import { openTempDb, type TempDb } from "../support/tempDb";
import { ulid, user } from "./helpers";
import { insertLead, listLeads, countLeads, findLeadByEmail, type LeadRecord } from "../../src/lib/db/repositories/leads";
import {
  insertRule, updateRule, deleteRule, findRule, listRules, enqueueOutbox, listDueOutbox, markOutbox, listOutbox,
  type OutboxRecord, type RuleRecord,
} from "../../src/lib/db/repositories/notifications";
import { validateLead, validateRule, LeadError } from "../../src/lib/leads";

let t: TempDb | null = null;
afterEach(() => { t?.close(); t = null; });

const NOW = "2026-12-28T10:00:00.000Z";

function lead(over: Partial<LeadRecord> = {}): LeadRecord {
  return {
    id: ulid(100), name: "Ada", email: "ada@example.io", phone: null, willingness: "now", marketingConsent: true,
    source: "demo", demoUserId: null, createdAt: NOW, ...over,
  };
}

function rule(over: Partial<RuleRecord> = {}): RuleRecord {
  return {
    id: ulid(200), name: "Welcome", trigger: "lead_created", audience: "demo_leads", delayMinutes: 0,
    title: "Welcome", body: "Thanks for trying the demo.", enabled: true, createdAt: NOW, updatedAt: NOW, ...over,
  };
}

function outbox(over: Partial<OutboxRecord> = {}): OutboxRecord {
  return {
    id: ulid(300), ruleId: null, recipientKind: "lead", recipientId: ulid(100), channel: "in_app",
    title: "Hi", body: "Hello", dueAt: "2026-12-28T09:00:00.000Z", sentAt: null, status: "queued", ...over,
  };
}

describe("migration 009", () => {
  it("creates the three tables and records version 9", () => {
    t = openTempDb();
    const names = (t.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('leads','notification_rules','notification_outbox') ORDER BY name").all() as { name: string }[]).map((r) => r.name);
    expect(names).toEqual(["leads", "notification_outbox", "notification_rules"]);
    const v = t.db.prepare("SELECT max(version) AS v FROM schema_migrations").get() as { v: number };
    expect(v.v).toBe(10); // migration 010 (sections) runs after 009
  });

  it("a lead survives deletion of its demo user (no cascade)", () => {
    t = openTempDb();
    const demoId = user(t.db, 1);
    insertLead(t.db, lead({ demoUserId: demoId }));
    t.db.prepare("DELETE FROM users WHERE id = ?").run(demoId);
    const kept = findLeadByEmail(t.db, "ada@example.io");
    expect(kept).not.toBeNull();
    expect(kept?.demoUserId).toBe(demoId);
  });

  it("rejects an email that is not lowercase", () => {
    t = openTempDb();
    expect(() => insertLead(t!.db, lead({ email: "Ada@Example.io" }))).toThrow(/CHECK/);
  });

  it("rejects an unknown willingness value", () => {
    t = openTempDb();
    expect(() => insertLead(t!.db, lead({ willingness: "maybe" as LeadRecord["willingness"] }))).toThrow(/CHECK/);
  });

  it("lists leads newest first, filters by willingness and search, and pages", () => {
    t = openTempDb();
    insertLead(t.db, lead({ id: ulid(101), email: "a@example.io", createdAt: "2026-12-28T08:00:00.000Z", willingness: "now" }));
    insertLead(t.db, lead({ id: ulid(102), name: "Grace", email: "grace@example.io", createdAt: "2026-12-28T09:00:00.000Z", willingness: "exploring" }));
    expect(listLeads(t.db, { limit: 10, offset: 0 }).map((l) => l.email)).toEqual(["grace@example.io", "a@example.io"]);
    expect(countLeads(t.db, { willingness: "now" })).toBe(1);
    expect(listLeads(t.db, { search: "GRACE", limit: 10, offset: 0 }).map((l) => l.id)).toEqual([ulid(102)]);
    expect(listLeads(t.db, { limit: 1, offset: 1 }).map((l) => l.id)).toEqual([ulid(101)]);
  });

  it("outbox due query returns only queued items due by now", () => {
    t = openTempDb();
    insertLead(t.db, lead());
    enqueueOutbox(t.db, outbox({ id: ulid(301), dueAt: "2026-12-28T09:00:00.000Z" }));
    enqueueOutbox(t.db, outbox({ id: ulid(302), dueAt: "2026-12-28T11:00:00.000Z" }));
    enqueueOutbox(t.db, outbox({ id: ulid(303), dueAt: "2026-12-28T08:00:00.000Z", status: "sent", sentAt: "2026-12-28T08:00:01.000Z" }));
    expect(listDueOutbox(t.db, NOW, 10).map((r) => r.id)).toEqual([ulid(301)]);
    expect(markOutbox(t.db, ulid(301), "sent", NOW)).toBe(true);
    expect(listDueOutbox(t.db, NOW, 10)).toEqual([]);
    expect(listOutbox(t.db, { status: "sent", limit: 10 }).map((r) => r.id).sort()).toEqual([ulid(301), ulid(303)].sort());
  });

  it("deleting a rule sets outbox rule_id to null and keeps the row", () => {
    t = openTempDb();
    insertRule(t.db, rule());
    enqueueOutbox(t.db, outbox({ ruleId: ulid(200) }));
    expect(deleteRule(t.db, ulid(200))).toBe(true);
    const rows = listOutbox(t.db, { limit: 10 });
    expect(rows).toHaveLength(1);
    expect(rows[0].ruleId).toBeNull();
  });

  it("updateRule changes only the given fields", () => {
    t = openTempDb();
    insertRule(t.db, rule());
    expect(updateRule(t.db, ulid(200), { enabled: false }, "2026-12-28T11:00:00.000Z")).toBe(true);
    const r = findRule(t.db, ulid(200));
    expect(r).toMatchObject({ enabled: false, title: "Welcome", delayMinutes: 0, updatedAt: "2026-12-28T11:00:00.000Z" });
    expect(listRules(t.db)).toHaveLength(1);
  });
});

describe("validateLead and validateRule", () => {
  it("cleans the phone and lowercases the email", () => {
    const v = validateLead({ name: "  Ada  ", email: " Ada@Example.IO ", phone: "+44 20-7946 0958", willingness: "one_month", marketingConsent: false });
    expect(v).toEqual({ name: "Ada", email: "ada@example.io", phone: "+442079460958", willingness: "one_month", marketingConsent: false });
    expect(validateLead({ name: "Ada", email: "ada@example.io", phone: "  ", willingness: "now", marketingConsent: true }).phone).toBeNull();
  });

  it("rejects a bad email, phone, willingness and non-boolean consent with field errors", () => {
    let caught: unknown = null;
    try { validateLead({ name: "Ada", email: "not-an-email", phone: "12", willingness: "soon", marketingConsent: "yes" }); } catch (e) { caught = e; }
    expect(caught).toBeInstanceOf(LeadError);
    expect(Object.keys((caught as LeadError).fields).sort()).toEqual(["email", "marketingConsent", "phone", "willingness"]);
  });

  it("rejects a rule delay above 10080 minutes and accepts exactly 10080", () => {
    const base = { name: "Nudge", trigger: "manual", audience: "registered", title: "Hi", body: "Body" };
    expect(() => validateRule({ ...base, delayMinutes: 10081 })).toThrow(LeadError);
    expect(validateRule({ ...base, delayMinutes: 10080 }).delayMinutes).toBe(10080);
  });
});
