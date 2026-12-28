// Pure validation for demo leads and notification rules. No I/O; throws LeadError with one message per bad field.
import type { RuleAudience, RuleTrigger } from "./db/repositories/notifications";
import type { Willingness } from "./db/repositories/leads";

export class LeadError extends Error {
  constructor(public readonly fields: Record<string, string>) {
    super(Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join("; "));
    this.name = "LeadError";
  }
}

export interface LeadInput {
  name: string; email: string; phone: string | null; willingness: Willingness; marketingConsent: boolean;
}

export type ValidLead = LeadInput; // name used by the demo route

export interface RuleInput {
  name: string; trigger: RuleTrigger; audience: RuleAudience; delayMinutes: number;
  title: string; body: string; enabled: boolean;
}

export const WILLINGNESS: readonly Willingness[] = ["now", "one_month", "three_months", "exploring"];
export const TRIGGERS: readonly RuleTrigger[] = ["lead_created", "manual"];
export const AUDIENCES: readonly RuleAudience[] = ["demo_leads", "registered", "all_leads"];
export const MAX_DELAY_MINUTES = 10080; // one week

// Lengths count code points, as SQLite's length() does, so the app and the CHECK constraints agree.
const chars = (s: string): number => Array.from(s).length;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9]+$/;

function asObject(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new LeadError({ form: "expected an object" });
  return raw as Record<string, unknown>;
}

function text(v: unknown, min: number, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return chars(t) >= min && chars(t) <= max ? t : null;
}

export function validateLead(raw: unknown): LeadInput {
  const o = asObject(raw);
  const errors: Record<string, string> = {};

  const name = text(o.name, 1, 80);
  if (name === null) errors.name = "name is required (1 to 80 characters)";

  const email = typeof o.email === "string" ? o.email.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 254) errors.email = "enter a valid email address (at most 254 characters)";

  let phone: string | null = null;
  if (o.phone !== undefined && o.phone !== null) {
    const cleaned = typeof o.phone === "string" ? o.phone.replace(/[\s-]/g, "") : "\u0000";
    if (cleaned !== "") { // blank means "no phone"
      if (!PHONE.test(cleaned) || cleaned.length < 7 || cleaned.length > 20) errors.phone = "phone must be 7 to 20 digits, optionally starting with +";
      else phone = cleaned;
    }
  }

  const willingness = WILLINGNESS.find((w) => w === o.willingness);
  if (willingness === undefined) errors.willingness = `willingness must be one of ${WILLINGNESS.join(", ")}`;

  if (typeof o.marketingConsent !== "boolean") errors.marketingConsent = "marketing consent must be true or false";

  if (Object.keys(errors).length > 0) throw new LeadError(errors);
  return { name: name!, email, phone, willingness: willingness!, marketingConsent: o.marketingConsent as boolean };
}

// Partial update for the demo wizard: only the fields sent are checked and returned. Missing fields are filled with
// valid placeholders so validateLead gives the same messages; placeholders are never returned.
const PATCH_FILLER = { name: "x", email: "a@b.co", phone: null, willingness: "exploring", marketingConsent: false };
export type LeadPatch = Partial<LeadInput>;

export function validateLeadPatch(raw: unknown): LeadPatch {
  const o = asObject(raw);
  const full = validateLead({ ...PATCH_FILLER, ...o });
  const keys = (Object.keys(PATCH_FILLER) as (keyof LeadInput)[]).filter((k) => k in o);
  return Object.fromEntries(keys.map((k) => [k, full[k]])) as LeadPatch;
}

export function validateRule(raw: unknown): RuleInput {
  const o = asObject(raw);
  const errors: Record<string, string> = {};

  const name = text(o.name, 1, 80);
  if (name === null) errors.name = "name is required (1 to 80 characters)";

  const trigger = TRIGGERS.find((t) => t === o.trigger);
  if (trigger === undefined) errors.trigger = `trigger must be one of ${TRIGGERS.join(", ")}`;

  const audience = AUDIENCES.find((a) => a === o.audience);
  if (audience === undefined) errors.audience = `audience must be one of ${AUDIENCES.join(", ")}`;

  const delay = o.delayMinutes;
  if (typeof delay !== "number" || !Number.isInteger(delay) || delay < 0 || delay > MAX_DELAY_MINUTES) {
    errors.delayMinutes = `delay must be a whole number of minutes from 0 to ${MAX_DELAY_MINUTES}`;
  }

  const title = text(o.title, 1, 120);
  if (title === null) errors.title = "title is required (1 to 120 characters)";

  const body = text(o.body, 1, 1000);
  if (body === null) errors.body = "body is required (1 to 1000 characters)";

  if (o.enabled !== undefined && typeof o.enabled !== "boolean") errors.enabled = "enabled must be true or false";

  if (Object.keys(errors).length > 0) throw new LeadError(errors);
  return {
    name: name!, trigger: trigger!, audience: audience!, delayMinutes: delay as number, title: title!, body: body!,
    enabled: o.enabled === undefined ? true : (o.enabled as boolean),
  };
}
