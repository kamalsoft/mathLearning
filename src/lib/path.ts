// Learning path: which skills sit in which stage, and their order inside a stage. Pure, client-safe.
// The admin-owned file (data/path.json) is read by pathStore.ts. DEFAULT_PATH is the static grouping in skills.ts.
import { SKILL_ORDER, SKILL_STAGE, type SkillId } from "./skills";

export const PATH_STAGES = ["1", "2", "3", "4", "5"] as const;
export type PathStageKey = (typeof PATH_STAGES)[number];
export interface PathConfig {
  schemaVersion: 1;
  stages: Record<PathStageKey, SkillId[]>;
}

export const DEFAULT_PATH: PathConfig = {
  schemaVersion: 1,
  stages: Object.fromEntries(PATH_STAGES.map((k) => [k, SKILL_ORDER.filter((s) => SKILL_STAGE[s] === Number(k))])) as PathConfig["stages"],
};

export type PathResult = { ok: true; value: PathConfig } | { ok: false; fields: Record<string, string> };

// Every SkillId must appear exactly once, in a non-empty stage 1–5. Collects all problems before failing.
export function validatePath(raw: unknown): PathResult {
  const fields: Record<string, string> = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { ok: false, fields: { path: "must be an object" } };
  const r = raw as Record<string, unknown>;
  if (r.schemaVersion !== 1) fields.schemaVersion = "schemaVersion must be 1";
  const stages = r.stages;
  if (typeof stages !== "object" || stages === null || Array.isArray(stages)) {
    return { ok: false, fields: { ...fields, stages: "stages must be an object with keys 1 to 5" } };
  }
  const st = stages as Record<string, unknown>;
  for (const key of Object.keys(st)) if (!(PATH_STAGES as readonly string[]).includes(key)) fields[`stages.${key}`] = "unknown stage (use 1 to 5)";

  const seen = new Map<string, string>();
  const known = new Set<string>(SKILL_ORDER);
  for (const key of PATH_STAGES) {
    const list = st[key];
    if (!Array.isArray(list)) { fields[`stages.${key}`] = "must be a list of skills"; continue; }
    if (list.length === 0) fields[`stages.${key}`] = "stage must not be empty";
    list.forEach((skill, i) => {
      const where = `stages.${key}[${i}]`;
      if (typeof skill !== "string" || !known.has(skill)) { fields[where] = "unknown skill"; return; }
      if (seen.has(skill)) fields[where] = `duplicate skill ${skill} (also in stage ${seen.get(skill)})`;
      else seen.set(skill, key);
    });
  }
  for (const skill of SKILL_ORDER) if (!seen.has(skill)) fields[`skills.${skill}`] = `missing skill ${skill}`;

  if (Object.keys(fields).length > 0) return { ok: false, fields };
  return {
    ok: true,
    value: { schemaVersion: 1, stages: Object.fromEntries(PATH_STAGES.map((k) => [k, [...(st[k] as SkillId[])]])) as PathConfig["stages"] },
  };
}
