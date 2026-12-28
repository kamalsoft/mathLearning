// Admin notification rules and the outbox they fill. Rows are written here; no sending happens in this module.
import type { Db } from "../connection";

export type RuleTrigger = "lead_created" | "manual";
export type RuleAudience = "demo_leads" | "registered" | "all_leads";
export type OutboxStatus = "queued" | "sent" | "failed" | "cancelled";
export type OutboxChannel = "in_app" | "email" | "sms";

export interface RuleRecord {
  id: string; name: string; trigger: RuleTrigger; audience: RuleAudience; delayMinutes: number;
  title: string; body: string; enabled: boolean; createdAt: string; updatedAt: string;
}

// Fields an admin may change. Omitted (undefined) fields keep their stored value.
export interface RulePatch {
  name?: string; trigger?: RuleTrigger; audience?: RuleAudience; delayMinutes?: number;
  title?: string; body?: string; enabled?: boolean;
}

export interface OutboxRecord {
  id: string; ruleId: string | null; recipientKind: "lead" | "user"; recipientId: string;
  channel: OutboxChannel; title: string; body: string; dueAt: string; sentAt: string | null; status: OutboxStatus;
}

interface RuleRow {
  id: string; name: string; trigger: RuleTrigger; audience: RuleAudience; delay_minutes: number;
  title: string; body: string; enabled: number; created_at: string; updated_at: string;
}
interface OutboxRow {
  id: string; rule_id: string | null; recipient_kind: "lead" | "user"; recipient_id: string; channel: OutboxChannel;
  title: string; body: string; due_at: string; sent_at: string | null; status: OutboxStatus;
}

const RULE_COLS = "id, name, trigger, audience, delay_minutes, title, body, enabled, created_at, updated_at";
const OUTBOX_COLS = "id, rule_id, recipient_kind, recipient_id, channel, title, body, due_at, sent_at, status";

const toRule = (r: RuleRow): RuleRecord => ({
  id: r.id, name: r.name, trigger: r.trigger, audience: r.audience, delayMinutes: r.delay_minutes,
  title: r.title, body: r.body, enabled: r.enabled === 1, createdAt: r.created_at, updatedAt: r.updated_at,
});

const toOutbox = (r: OutboxRow): OutboxRecord => ({
  id: r.id, ruleId: r.rule_id, recipientKind: r.recipient_kind, recipientId: r.recipient_id, channel: r.channel,
  title: r.title, body: r.body, dueAt: r.due_at, sentAt: r.sent_at, status: r.status,
});

export function insertRule(db: Db, rule: RuleRecord): void {
  db.prepare(`INSERT INTO notification_rules (${RULE_COLS}) VALUES (@id, @name, @trigger, @audience, @delay_minutes, @title, @body, @enabled, @created_at, @updated_at)`).run({
    id: rule.id, name: rule.name, trigger: rule.trigger, audience: rule.audience, delay_minutes: rule.delayMinutes,
    title: rule.title, body: rule.body, enabled: rule.enabled ? 1 : 0, created_at: rule.createdAt, updated_at: rule.updatedAt,
  });
}

// COALESCE keeps the stored value for each field the patch leaves undefined (null binds for those).
export function updateRule(db: Db, id: string, patch: RulePatch, updatedAt: string): boolean {
  const r = db.prepare(`UPDATE notification_rules SET
      name = COALESCE(@name, name), trigger = COALESCE(@trigger, trigger), audience = COALESCE(@audience, audience),
      delay_minutes = COALESCE(@delay_minutes, delay_minutes), title = COALESCE(@title, title), body = COALESCE(@body, body),
      enabled = COALESCE(@enabled, enabled), updated_at = @updated_at
    WHERE id = @id`).run({
    id, name: patch.name ?? null, trigger: patch.trigger ?? null, audience: patch.audience ?? null,
    delay_minutes: patch.delayMinutes ?? null, title: patch.title ?? null, body: patch.body ?? null,
    enabled: patch.enabled === undefined ? null : patch.enabled ? 1 : 0, updated_at: updatedAt,
  });
  return r.changes === 1;
}

// Outbox rows keep their history: the FK sets rule_id to NULL when a rule is deleted.
export function deleteRule(db: Db, id: string): boolean {
  return db.prepare("DELETE FROM notification_rules WHERE id = ?").run(id).changes === 1;
}

export function listRules(db: Db): RuleRecord[] {
  return (db.prepare(`SELECT ${RULE_COLS} FROM notification_rules ORDER BY created_at, id`).all() as RuleRow[]).map(toRule);
}

export function findRule(db: Db, id: string): RuleRecord | null {
  const row = db.prepare(`SELECT ${RULE_COLS} FROM notification_rules WHERE id = ?`).get(id) as RuleRow | undefined;
  return row ? toRule(row) : null;
}

export function enqueueOutbox(db: Db, row: OutboxRecord): void {
  db.prepare(`INSERT INTO notification_outbox (${OUTBOX_COLS}) VALUES (@id, @rule_id, @recipient_kind, @recipient_id, @channel, @title, @body, @due_at, @sent_at, @status)`).run({
    id: row.id, rule_id: row.ruleId, recipient_kind: row.recipientKind, recipient_id: row.recipientId, channel: row.channel,
    title: row.title, body: row.body, due_at: row.dueAt, sent_at: row.sentAt, status: row.status,
  });
}

// Queued items whose due time has passed, oldest first. The (status, due_at) index serves this query.
export function listDueOutbox(db: Db, nowIso: string, limit: number): OutboxRecord[] {
  return (db.prepare(`SELECT ${OUTBOX_COLS} FROM notification_outbox WHERE status = 'queued' AND due_at <= ? ORDER BY due_at, id LIMIT ?`)
    .all(nowIso, limit) as OutboxRow[]).map(toOutbox);
}

export function markOutbox(db: Db, id: string, status: OutboxStatus, sentAt: string | null): boolean {
  return db.prepare("UPDATE notification_outbox SET status = ?, sent_at = ? WHERE id = ?").run(status, sentAt, id).changes === 1;
}

export function listOutbox(db: Db, opts: { status?: OutboxStatus; limit: number }): OutboxRecord[] {
  const rows = opts.status === undefined
    ? db.prepare(`SELECT ${OUTBOX_COLS} FROM notification_outbox ORDER BY due_at DESC, id DESC LIMIT ?`).all(opts.limit)
    : db.prepare(`SELECT ${OUTBOX_COLS} FROM notification_outbox WHERE status = ? ORDER BY due_at DESC, id DESC LIMIT ?`).all(opts.status, opts.limit);
  return (rows as OutboxRow[]).map(toOutbox);
}
