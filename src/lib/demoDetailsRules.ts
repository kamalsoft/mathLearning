// Pure rules for the demo details form. Same limits as validateLead in src/lib/leads.ts, so the button is enabled
// only when the server will accept the details. No I/O.
export type Willingness = "now" | "one_month" | "three_months" | "exploring";
export type DemoDetailsKey = "name" | "email" | "phone" | "willingness";
export interface DemoDetailsValues { name: string; email: string; phone: string; willingness: Willingness | null; consent: boolean }

// Focus and error order: the first invalid field in this order receives focus on submit.
export const DEMO_DETAILS_ORDER: DemoDetailsKey[] = ["name", "email", "phone", "willingness"];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_MESSAGE = "Phone must be 7 to 20 digits, optionally starting with +.";
const chars = (s: string): number => Array.from(s).length;

export function phoneOk(raw: string): boolean {
  const cleaned = raw.replace(/[\s-]/g, "");
  return cleaned === "" || (/^\+?[0-9]+$/.test(cleaned) && cleaned.length >= 7 && cleaned.length <= 20);
}

export function demoDetailsErrors(v: DemoDetailsValues): Partial<Record<DemoDetailsKey, string>> {
  const e: Partial<Record<DemoDetailsKey, string>> = {};
  const name = v.name.trim();
  if (!name) e.name = "Enter your name.";
  else if (chars(name) > 80) e.name = "Name must be 80 characters or fewer.";
  const email = v.email.trim();
  if (!EMAIL.test(email) || email.length > 254) e.email = "Enter an email address like name@example.com.";
  if (!phoneOk(v.phone)) e.phone = PHONE_MESSAGE;
  if (v.willingness === null) e.willingness = "Choose how soon you would like to start.";
  return e;
}

// The text shown next to the disabled button. Null when the form can be sent.
export function demoDetailsBlocker(v: DemoDetailsValues): string | null {
  const e = demoDetailsErrors(v);
  if (e.name || e.email) return "Add your name and email to continue";
  if (e.willingness) return "Choose when you would like to start to continue";
  if (e.phone) return "Check your phone number to continue";
  return null;
}
