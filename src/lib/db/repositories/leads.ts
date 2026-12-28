// Demo-visitor leads. No foreign key to users: a lead outlives the demo account it came from.
import type { Db } from "../connection";

export type Willingness = "now" | "one_month" | "three_months" | "exploring";

export interface LeadRecord {
  id: string; name: string; email: string; phone: string | null; willingness: Willingness;
  marketingConsent: boolean; source: "demo"; demoUserId: string | null; createdAt: string;
}

export interface LeadFilter { willingness?: string; search?: string }

interface Row {
  id: string; name: string; email: string; phone: string | null; willingness: Willingness;
  marketing_consent: number; source: "demo"; demo_user_id: string | null; created_at: string;
}

const COLS = "id, name, email, phone, willingness, marketing_consent, source, demo_user_id, created_at";

const toRecord = (r: Row): LeadRecord => ({
  id: r.id, name: r.name, email: r.email, phone: r.phone, willingness: r.willingness,
  marketingConsent: r.marketing_consent === 1, source: r.source, demoUserId: r.demo_user_id, createdAt: r.created_at,
});

// Escapes LIKE wildcards so a search for "50%" matches that text and nothing wider.
const likeOf = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

// Builds the WHERE clause from fixed fragments; every user value is a bound parameter.
function where(filter: LeadFilter): { sql: string; params: Record<string, string> } {
  const parts: string[] = [];
  const params: Record<string, string> = {};
  if (filter.willingness !== undefined) { parts.push("willingness = @willingness"); params.willingness = filter.willingness; }
  if (filter.search !== undefined && filter.search.trim() !== "") {
    parts.push("(name LIKE @search ESCAPE '\\' OR email LIKE @search ESCAPE '\\')");
    params.search = likeOf(filter.search.trim().toLowerCase());
  }
  return { sql: parts.length ? `WHERE ${parts.join(" AND ")}` : "", params };
}

export function insertLead(db: Db, lead: LeadRecord): void {
  db.prepare(`INSERT INTO leads (${COLS}) VALUES (@id, @name, @email, @phone, @willingness, @marketing_consent, @source, @demo_user_id, @created_at)`).run({
    id: lead.id, name: lead.name, email: lead.email, phone: lead.phone, willingness: lead.willingness,
    marketing_consent: lead.marketingConsent ? 1 : 0, source: lead.source, demo_user_id: lead.demoUserId, created_at: lead.createdAt,
  });
}

// Newest first. Search matches name or email, case-insensitively for ASCII.
export function listLeads(db: Db, opts: LeadFilter & { limit: number; offset: number }): LeadRecord[] {
  const w = where(opts);
  const rows = db.prepare(`SELECT ${COLS} FROM leads ${w.sql} ORDER BY created_at DESC, id DESC LIMIT @limit OFFSET @offset`)
    .all({ ...w.params, limit: opts.limit, offset: opts.offset }) as Row[];
  return rows.map(toRecord);
}

export function countLeads(db: Db, filter: LeadFilter): number {
  const w = where(filter);
  return (db.prepare(`SELECT count(*) AS n FROM leads ${w.sql}`).get(w.params) as { n: number }).n;
}

export function findLeadByEmail(db: Db, email: string): LeadRecord | null {
  const row = db.prepare(`SELECT ${COLS} FROM leads WHERE email = ? ORDER BY created_at DESC LIMIT 1`).get(email) as Row | undefined;
  return row ? toRecord(row) : null;
}

export function findLeadByDemoUser(db: Db, demoUserId: string): LeadRecord | null {
  const row = db.prepare(`SELECT ${COLS} FROM leads WHERE demo_user_id = ? ORDER BY created_at ASC LIMIT 1`).get(demoUserId) as Row | undefined;
  return row ? toRecord(row) : null;
}

// Column names come from this fixed map, never from input; values are bound parameters.
const PATCH_COLUMN = { name: "name", email: "email", phone: "phone", willingness: "willingness", marketingConsent: "marketing_consent" } as const;
export type LeadPatchFields = Partial<{ name: string; email: string; phone: string | null; willingness: Willingness; marketingConsent: boolean }>;

// One row per demo user: updates the row that exists, otherwise inserts it. Runs in one transaction, so two saves cannot both insert.
// A new row needs name and email; the caller checks that first.
export function upsertLeadForDemoUser(db: Db, demoUserId: string, patch: LeadPatchFields, newId: string, now: string): void {
  const keys = (Object.keys(PATCH_COLUMN) as (keyof typeof PATCH_COLUMN)[]).filter((k) => k in patch);
  const value = (k: keyof typeof PATCH_COLUMN): string | number | null => {
    const v = patch[k];
    if (k === "marketingConsent") return v ? 1 : 0;
    return (v ?? null) as string | null;
  };
  const params = Object.fromEntries(keys.map((k) => [`p_${k}`, value(k)])) as Record<string, string | number | null>;
  db.transaction(() => {
    const existing = db.prepare("SELECT id FROM leads WHERE demo_user_id = @demoUserId ORDER BY created_at ASC LIMIT 1").get({ demoUserId }) as { id: string } | undefined;
    if (existing) {
      if (keys.length === 0) return;
      const set = keys.map((k) => `${PATCH_COLUMN[k]} = @p_${k}`).join(", ");
      db.prepare(`UPDATE leads SET ${set} WHERE id = @id`).run({ ...params, id: existing.id });
      return;
    }
    if (patch.name === undefined || patch.email === undefined) throw new Error("name and email are needed before the lead can be saved");
    insertLead(db, {
      id: newId, name: patch.name, email: patch.email, phone: patch.phone ?? null, willingness: patch.willingness ?? "exploring",
      marketingConsent: patch.marketingConsent ?? false, source: "demo", demoUserId, createdAt: now,
    });
  })();
}
