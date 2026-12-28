// Demo section switches: which tabs a demo visitor may use. Pure: no file access here (see demoAccessStore.ts).
export const DEMO_SECTIONS = ["learn", "practice", "assignments", "report", "settings"] as const;
export type DemoSection = (typeof DEMO_SECTIONS)[number];

export interface DemoAccessConfig {
  schemaVersion: 1;
  sections: Record<DemoSection, boolean>;
}

export const DEFAULT_DEMO_ACCESS: DemoAccessConfig = {
  schemaVersion: 1,
  sections: { learn: true, practice: true, assignments: false, report: false, settings: false },
};

export class DemoAccessError extends Error {
  constructor(public readonly fields: Record<string, string>) {
    super(`invalid demo access: ${Object.keys(fields).join(", ")}`);
    this.name = "DemoAccessError";
  }
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// Strict: only schemaVersion and sections, only the five known sections, and each switch must be a boolean.
export function validateDemoAccess(raw: unknown): DemoAccessConfig {
  const fields: Record<string, string> = {};
  if (!isPlainObject(raw)) throw new DemoAccessError({ demoAccess: "must be an object" });
  for (const key of Object.keys(raw)) if (key !== "schemaVersion" && key !== "sections") fields[key] = "unknown key";
  if (raw.schemaVersion !== 1) fields.schemaVersion = "schemaVersion must be 1";
  if (!isPlainObject(raw.sections)) {
    fields.sections = "sections must be an object";
    throw new DemoAccessError(fields);
  }
  const sections = raw.sections;
  for (const key of Object.keys(sections)) if (!(DEMO_SECTIONS as readonly string[]).includes(key)) fields[`sections.${key}`] = "unknown section";
  for (const key of DEMO_SECTIONS) if (typeof sections[key] !== "boolean") fields[`sections.${key}`] = "must be true or false";
  if (Object.keys(fields).length > 0) throw new DemoAccessError(fields);
  return {
    schemaVersion: 1,
    sections: { learn: sections.learn as boolean, practice: sections.practice as boolean, assignments: sections.assignments as boolean, report: sections.report as boolean, settings: sections.settings as boolean },
  };
}
