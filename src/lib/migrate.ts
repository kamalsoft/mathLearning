import type { LearnerState } from "@/core/types";
import { emptyProgress, type SkillId, type SkillProgress } from "./skills";
import { initialState } from "./state";

// Schema migrations: v1 (rule-only progress) → v2 (skill model). Add a branch per future bump.
export function migrateState(raw: unknown): LearnerState | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.schemaVersion === 2) return raw as LearnerState;
  if (r.schemaVersion === 1) {
    // An unparseable v1 updatedAt would make toISOString() throw; fall back to now.
    const parsed = typeof r.updatedAt === "string" ? Date.parse(r.updatedAt) : NaN;
    const base = initialState(Number.isNaN(parsed) ? new Date() : new Date(parsed), String(r.userId ?? "usr_local"));
    const oldRules = (r.rules ?? {}) as Record<string, { attempts: number; correct: number; last20: boolean[] }>;
    const skills: Partial<Record<SkillId, SkillProgress>> = {};
    for (const [id, p] of Object.entries(oldRules)) {
      skills[id as SkillId] = { ...emptyProgress(), attempts: p.attempts, correct: p.correct, last20: p.last20 ?? [] };
    }
    return {
      ...base,
      activeSkill: (r.activeRule as SkillId) ?? "x2",
      unlocked: (r.unlockedRules as SkillId[]) ?? ["x2"],
      skills,
      openErrorTags: (r.openErrorTags as LearnerState["openErrorTags"]) ?? {},
      updatedAt: base.updatedAt,
    };
  }
  return null;
}
