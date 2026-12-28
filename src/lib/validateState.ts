import { HISTORY_KEEP, SKILL_ORDER } from "./skills";
import type { LearnerState } from "@/core/types";

export const MAX_BODY_BYTES = 256 * 1024;

const isCount = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0;
const isIso = (v: unknown): boolean => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));

function skillProblem(id: string, p: unknown): string | null {
  if (typeof p !== "object" || p === null) return `skills.${id} must be an object`;
  const { attempts, correct, last20, box, dueAt, lastPracticedAt, mod9Checks } = p as Record<string, unknown>;
  if (!isCount(attempts) || !isCount(correct) || (correct as number) > (attempts as number)) return `skills.${id}: attempts/correct invalid`;
  if (!Array.isArray(last20) || last20.length > HISTORY_KEEP || !last20.every((v) => typeof v === "boolean")) return `skills.${id}: last20 invalid`;
  if (!Number.isInteger(box) || (box as number) < 1 || (box as number) > 5) return `skills.${id}: box must be 1-5`;
  if (!(dueAt === null || isIso(dueAt))) return `skills.${id}: dueAt must be ISO or null`;
  if (!(lastPracticedAt === null || isIso(lastPracticedAt))) return `skills.${id}: lastPracticedAt must be ISO or null`;
  if (!isCount(mod9Checks)) return `skills.${id}: mod9Checks invalid`;
  return null;
}

// Trust-boundary validation for PUT /api/state. Returns an error string or null.
export function validateLearnerState(input: unknown): string | null {
  if (typeof input !== "object" || input === null) return "body must be an object";
  const s = input as Partial<LearnerState>;
  if (typeof s.userId !== "string" || s.userId.length === 0 || s.userId.length > 64) return "userId invalid";
  if (s.schemaVersion !== 2) return "schemaVersion must be 2";
  if (typeof s.startedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s.startedOn)) return "startedOn must be YYYY-MM-DD";
  if (!SKILL_ORDER.includes(s.activeSkill as never)) return "activeSkill unknown";
  if (!Array.isArray(s.unlocked) || !s.unlocked.every((k) => SKILL_ORDER.includes(k as never))) return "unlocked invalid";
  if (new Set(s.unlocked).size !== s.unlocked.length) return "unlocked must be unique";
  if (typeof s.skills !== "object" || s.skills === null) return "skills must be an object";
  for (const [id, p] of Object.entries(s.skills)) {
    if (!SKILL_ORDER.includes(id as never)) return "skills has unknown key";
    const problem = skillProblem(id, p);
    if (problem) return problem;
  }
  if (typeof s.openErrorTags !== "object" || s.openErrorTags === null) return "openErrorTags must be an object";
  if (!Object.values(s.openErrorTags).every(isCount)) return "openErrorTags values must be non-negative integers";
  if (!Number.isInteger(s.zeroHintStreak) || !Number.isInteger(s.bestZeroHintStreak)) return "streaks must be integers";
  if (!Array.isArray(s.recentLatencyMs) || s.recentLatencyMs.length > 50 || !s.recentLatencyMs.every(isCount)) return "recentLatencyMs invalid";
  if (s.sections !== undefined && (typeof s.sections !== "object" || s.sections === null)) return "sections must be an object";
  if (typeof s.updatedAt !== "string" || Number.isNaN(Date.parse(s.updatedAt))) return "updatedAt must be ISO";
  return null;
}

export type BodyResult = { ok: true; body: unknown } | { ok: false; status: 400 | 413; error: string };

// Reads a request body under MAX_BODY_BYTES, checking Content-Length first and the real byte length second.
export async function readJsonBody(request: Request): Promise<BodyResult> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return { ok: false, status: 413, error: "body too large" };
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) return { ok: false, status: 413, error: "body too large" };
  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: "invalid JSON" };
  }
}
