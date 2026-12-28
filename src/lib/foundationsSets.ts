// Server-issued Foundations check sets. The answers never leave the server: a set is kept in memory with its specs,
// graded once against the submitted answers, and expires. A new set is issued for every attempt.
import { randomInt, randomUUID } from "node:crypto";
import type { DrillSpec } from "@/core/types";
import { createStudioKernel, generateValidated } from "@/core/studio";
import { mulberry32 } from "./drillGen";
import { gradeAnswer } from "./grading";
import { FOUNDATIONS_ITEMS, FOUNDATIONS_SKILLS } from "./sections";

export const SET_TTL_MS = 15 * 60 * 1000;

interface IssuedSet { userId: string; specs: DrillSpec[]; expiresAt: number; graded: boolean }
// shortcut: sets live in process memory, so a restart or a second server instance drops them and the learner starts a new set; move to a table when the store is shared.
const sets = new Map<string, IssuedSet>();
const kernel = createStudioKernel();

export function issueSet(userId: string, now = Date.now()): { setId: string; expiresAt: string; specs: DrillSpec[] } {
  for (const [id, s] of sets) if (s.expiresAt <= now) sets.delete(id);
  const rng = mulberry32(randomInt(2 ** 32));
  const specs = Array.from({ length: FOUNDATIONS_ITEMS }, (_, i) => generateValidated(FOUNDATIONS_SKILLS[i % FOUNDATIONS_SKILLS.length], rng, kernel));
  const setId = randomUUID();
  const expiresAt = now + SET_TTL_MS;
  sets.set(setId, { userId, specs, expiresAt, graded: false });
  return { setId, expiresAt: new Date(expiresAt).toISOString(), specs };
}

export type GradeSetResult = { ok: true; correct: number } | { ok: false; status: 422 | 409; error: string };

// Grades and consumes the set in one synchronous step, so a set can be graded only once even under concurrent requests.
export function gradeSet(userId: string, setId: string, answers: string[], now = Date.now()): GradeSetResult {
  const set = sets.get(setId);
  if (!set || set.userId !== userId || set.expiresAt <= now) return { ok: false, status: 422, error: "This check set is unknown or has expired. Start a new set." };
  if (set.graded) return { ok: false, status: 409, error: "This set was already submitted. Start a new set." };
  set.graded = true;
  return { ok: true, correct: set.specs.filter((spec, i) => gradeAnswer(spec, answers[i]).correct).length };
}
