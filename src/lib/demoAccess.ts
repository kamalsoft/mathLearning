// Demo section switches and the items inside each section a demo visitor may use. Pure: no file access here (see demoAccessStore.ts).
import { LEARN_MODULES } from "@/content/learn";
import { SKILL_LABEL, SKILL_ORDER, SKILL_STAGE } from "@/lib/skills";

export const DEMO_SECTIONS = ["learn", "practice", "assignments", "report", "settings"] as const;
export type DemoSection = (typeof DEMO_SECTIONS)[number];

// What a demo visitor sees inside each section. Submitting or uploading an assignment is never offered to demo visitors.
export const DEMO_ITEM_CATALOG: Record<DemoSection, { id: string; label: string }[]> = {
  learn: LEARN_MODULES.map((m) => ({ id: m.id, label: m.title })),
  practice: SKILL_ORDER.map((id) => ({ id, label: `${SKILL_LABEL[id]} · Stage ${SKILL_STAGE[id]}` })),
  assignments: [{ id: "print", label: "Print button" }, { id: "download", label: "Download PDF" }],
  report: [
    { id: "index", label: "Composite index and badges" },
    { id: "skills", label: "Skill mastery" },
    { id: "errors", label: "Error heatmap and alerts" },
    { id: "assignments", label: "Assignment tracking" },
    { id: "history", label: "Attempt history" },
  ],
  settings: [{ id: "appearance", label: "Appearance (theme)" }, { id: "account", label: "Account (name and profile)" }],
};

export type DemoItems = Record<DemoSection, string[]>;

export interface DemoAccessConfig {
  schemaVersion: 1;
  sections: Record<DemoSection, boolean>;
  items: DemoItems;
}

export const DEFAULT_DEMO_ITEMS: DemoItems = Object.fromEntries(
  DEMO_SECTIONS.map((s) => [s, DEMO_ITEM_CATALOG[s].map((i) => i.id)]),
) as DemoItems;

export const DEFAULT_DEMO_ACCESS: DemoAccessConfig = {
  schemaVersion: 1,
  sections: { learn: true, practice: true, assignments: false, report: false, settings: false },
  items: DEFAULT_DEMO_ITEMS,
};

export class DemoAccessError extends Error {
  constructor(public readonly fields: Record<string, string>) {
    super(`invalid demo access: ${Object.keys(fields).join(", ")}`);
    this.name = "DemoAccessError";
  }
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// Keeps the canonical order of the known ids. Returns the ids, or the error text.
function checkIds(list: unknown, known: string[]): { ids?: string[]; error?: string } {
  if (!Array.isArray(list)) return { error: "must be a list" };
  for (const id of list) if (typeof id !== "string" || !known.includes(id)) return { error: `unknown item: ${String(id)}` };
  if (new Set(list).size !== list.length) return { error: "duplicate item" };
  if (list.length === 0) return { error: "choose at least one item, or switch the section off" };
  return { ids: known.filter((id) => list.includes(id)) };
}

// Strict: known keys only, five known sections as booleans, and item lists (each optional; missing = all items).
export function validateDemoAccess(raw: unknown): DemoAccessConfig {
  const fields: Record<string, string> = {};
  if (!isPlainObject(raw)) throw new DemoAccessError({ demoAccess: "must be an object" });
  for (const key of Object.keys(raw)) if (!["schemaVersion", "sections", "items"].includes(key)) fields[key] = "unknown key";
  if (raw.schemaVersion !== 1) fields.schemaVersion = "schemaVersion must be 1";
  if (!isPlainObject(raw.sections)) {
    fields.sections = "sections must be an object";
    throw new DemoAccessError(fields);
  }
  const sections = raw.sections;
  for (const key of Object.keys(sections)) if (!(DEMO_SECTIONS as readonly string[]).includes(key)) fields[`sections.${key}`] = "unknown section";
  for (const key of DEMO_SECTIONS) if (typeof sections[key] !== "boolean") fields[`sections.${key}`] = "must be true or false";

  const items: DemoItems = { ...DEFAULT_DEMO_ITEMS };
  if (raw.items !== undefined) {
    if (!isPlainObject(raw.items)) {
      fields.items = "items must be an object";
    } else {
      for (const key of Object.keys(raw.items)) if (!(DEMO_SECTIONS as readonly string[]).includes(key)) fields[`items.${key}`] = "unknown items list";
      for (const key of DEMO_SECTIONS) {
        if (raw.items[key] === undefined) continue;
        const r = checkIds(raw.items[key], DEMO_ITEM_CATALOG[key].map((i) => i.id));
        if (r.error) fields[`items.${key}`] = r.error;
        else items[key] = r.ids as string[];
      }
    }
  }
  if (Object.keys(fields).length > 0) throw new DemoAccessError(fields);
  return {
    schemaVersion: 1,
    sections: { learn: sections.learn as boolean, practice: sections.practice as boolean, assignments: sections.assignments as boolean, report: sections.report as boolean, settings: sections.settings as boolean },
    items,
  };
}

// Demo practice cap: drill attempts one demo visitor may record per rolling window. Enforced on the server (POST /api/report, kind drill).
export const DEMO_PRACTICE_LIMIT = 50;
export const DEMO_PRACTICE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const DEMO_PRACTICE_LIMIT_TEXT = `Demo practice limit reached (${DEMO_PRACTICE_LIMIT} drills in 24 hours). Sign up to keep practising.`;

// Client guards. Until the config has loaded, or if it failed to load, a demo visitor sees nothing (fail closed).
export function demoSectionShown(access: DemoAccessConfig | null, section: DemoSection): boolean {
  return access !== null && access.sections[section] === true;
}
export function demoItemsShown(access: DemoAccessConfig | null, section: DemoSection): string[] {
  return access === null ? [] : access.items[section];
}
