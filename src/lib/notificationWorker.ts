// Automation rules: planRule writes outbox rows, deliverDue sends the due ones. Only in_app reaches a person.
// Email and SMS have no provider yet (decision L5), so those rows are marked failed.
import { randomUUID } from "node:crypto";
import { getDb, type Db } from "./db/connection";
import { listUserRows } from "./db/repositories/users";
import { listLeads, type LeadRecord } from "./db/repositories/leads";
import {
  enqueueOutbox, listDueOutbox, listOutbox, listRules, markOutbox, type OutboxRecord, type RuleRecord,
} from "./db/repositories/notifications";
import { createMessage } from "./messageStore";

export const DELIVER_BATCH = 200;
const LEAD_PAGE = 500;

// Every lead, paged, newest first (the repository order).
function allLeads(db: Db): LeadRecord[] {
  const out: LeadRecord[] = [];
  for (let offset = 0; ; offset += LEAD_PAGE) {
    const page = listLeads(db, { limit: LEAD_PAGE, offset });
    out.push(...page);
    if (page.length < LEAD_PAGE) return out;
  }
}

// shortcut: dedupe loads every outbox row, which is fine at this scale, upgrade to an indexed (rule_id, recipient_id) lookup when the outbox grows.
function alreadyPlanned(db: Db): Set<string> {
  return new Set(listOutbox(db, { limit: 1_000_000 })
    .filter((r) => r.ruleId !== null && (r.status === "queued" || r.status === "sent"))
    .map((r) => `${r.ruleId}|${r.recipientId}|${r.channel}`));
}

// Writes the outbox rows for one rule. scopeLead limits lead audiences to one lead (used by planForNewLead).
// Consent gates email and SMS: a lead without marketing consent gets no row. Leads have no in-app inbox.
// Repeat runs do not duplicate: a rule reaches a recipient and channel at most once while queued or sent.
export function planRule(db: Db, rule: RuleRecord, now: Date, scopeLead?: LeadRecord): number {
  const dueAt = new Date(now.getTime() + rule.delayMinutes * 60_000).toISOString();
  const seen = alreadyPlanned(db);
  const rows: Omit<OutboxRecord, "id">[] = [];
  const add = (recipientKind: "lead" | "user", recipientId: string, channel: OutboxRecord["channel"]) => {
    const key = `${rule.id}|${recipientId}|${channel}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({ ruleId: rule.id, recipientKind, recipientId, channel, title: rule.title, body: rule.body, dueAt, sentAt: null, status: "queued" });
  };

  if (rule.audience === "registered") {
    for (const u of listUserRows(db)) {
      if (u.role === "learner" && u.status === "approved" && !u.isDemo) add("user", u.id, "in_app");
    }
  } else {
    const leads = scopeLead ? [scopeLead] : allLeads(db);
    for (const lead of leads) {
      if (!lead.marketingConsent) continue;
      add("lead", lead.id, "email");
      if (lead.phone) add("lead", lead.id, "sms");
    }
  }
  for (const row of rows) enqueueOutbox(db, { id: randomUUID(), ...row });
  return rows.length;
}

// Called by the lead save path: plans every enabled lead_created rule for the new lead.
export function planForNewLead(lead: LeadRecord, now: Date, db: Db = getDb()): number {
  return listRules(db)
    .filter((r) => r.enabled && r.trigger === "lead_created")
    .reduce((sum, r) => sum + planRule(db, r, now, lead), 0);
}

export interface DeliveryCounts { sent: number; failed: number }

// Delivers queued rows whose due time has passed. fromUserId is the admin who ran the job (the message author).
// shortcut: no error column in notification_outbox, so a failure reason is logged, not stored; add a column when a provider lands.
export async function deliverDue(now: Date, fromUserId: string, db: Db = getDb(), limit = DELIVER_BATCH): Promise<DeliveryCounts> {
  const counts: DeliveryCounts = { sent: 0, failed: 0 };
  for (const row of listDueOutbox(db, now.toISOString(), limit)) {
    if (row.channel !== "in_app") {
      console.warn(`notification ${row.id}: ${row.channel} has no provider configured (decision L5)`);
      markOutbox(db, row.id, "failed", null);
      counts.failed++;
      continue;
    }
    try {
      await createMessage({ title: row.title, body: row.body, audience: "user", userId: row.recipientId }, fromUserId);
      markOutbox(db, row.id, "sent", now.toISOString());
      counts.sent++;
    } catch (err) {
      console.warn(`notification ${row.id} failed: ${err instanceof Error ? err.message : "unknown error"}`);
      markOutbox(db, row.id, "failed", null);
      counts.failed++;
    }
  }
  return counts;
}
