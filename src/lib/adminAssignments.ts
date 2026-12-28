// Admin assignment management: reads across every learner's folder and the admin-only assign action. Server-only.
import { userDataDir } from "./apiPaths";
import { listPublicUsers, type PublicUser } from "./auth/userStore";
import { ASSIGNMENT_BANK, type AssignmentTemplate, type Tier } from "./assignmentBank";
import { assignmentFromTemplate, assignmentLevel, assignmentSkills } from "./assignments";
import { assignNext, listTemplateHistory, loadAssignments } from "./assignmentStore";
import { selectAssignment } from "./assignmentSelect";
import { loadLearnerState } from "./assignmentHttp";
import { DEFAULT_SCHEDULE, type Schedule } from "./assignmentSchedule";
import { AssignmentError, type Assignment, type AssignmentRecord } from "./assignmentTypes";
import { loadPath } from "./pathStore";
import type { TrendRow } from "./assignmentTracking";
import type { SkillId } from "./skills";

export type AssignmentStatus = "open" | "submitted" | "reviewed";

export interface LearnerRecords { learner: PublicUser; records: AssignmentRecord[] }

// Status from the latest submission: no submission yet means open.
export function statusOf(rec: AssignmentRecord): AssignmentStatus {
  const latest = rec.submissions[rec.submissions.length - 1];
  return latest ? latest.status : "open";
}

// Every learner's assignments. Reads each learner's folder once; the caller decides what to show.
export function allLearnerRecords(): LearnerRecords[] {
  return listPublicUsers().map((learner) => ({ learner, records: loadAssignments(userDataDir(learner.id)).assignments }));
}

export interface AssignmentRow {
  id: string;
  learnerId: string;
  learnerName: string;
  learnerEmail: string;
  title: string;
  level: number;
  skills: SkillId[];
  templateId: string | null;
  tier: Tier | null;
  periodKey: string | null;
  createdAt: string;
  startedAt: string | null;
  status: AssignmentStatus;
  submissionCount: number;
  percent: number | null;         // first submission's score
  durationSec: number | null;     // first submission's completion time
}

export function rowOf(learner: PublicUser, rec: AssignmentRecord): AssignmentRow {
  const a = rec.assignment;
  const first = rec.submissions[0];
  return {
    id: a.id,
    learnerId: learner.id,
    learnerName: learner.name,
    learnerEmail: learner.email,
    title: a.title,
    level: a.level,
    skills: a.skills,
    templateId: a.templateId ?? null,
    tier: a.tier ?? null,
    periodKey: a.periodKey ?? null,
    createdAt: a.createdAt,
    startedAt: a.startedAt ?? null,
    status: statusOf(rec),
    submissionCount: rec.submissions.length,
    percent: first ? first.percent : null,
    durationSec: first?.durationSec ?? null,
  };
}

export function trendRowOf(rec: AssignmentRecord): TrendRow {
  const first = rec.submissions[0];
  return {
    templateId: rec.assignment.templateId ?? null,
    skills: rec.assignment.skills,
    submitted: rec.submissions.length > 0,
    percent: first ? first.percent : null,
    durationSec: first?.durationSec ?? null,
  };
}

// Template usage across all learners: how many assignments used each template id.
export function timesUsed(all: LearnerRecords[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { records } of all) {
    for (const r of records) {
      const id = r.assignment.templateId;
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

export function findTemplate(id: string): AssignmentTemplate | undefined {
  return ASSIGNMENT_BANK.find((t) => t.id === id);
}

export interface AssignInput {
  learner: PublicUser;
  templateId: string | null;   // null: the system picks a template for the learner's level, skills and tier
  replace: boolean;
  schedule?: Schedule;
  now: Date;
}

// Builds and stores one assignment for a learner. Throws AssignmentError (409 open exists, 404 unknown template, 422 no templates).
export async function assignToLearner({ learner, templateId, replace, schedule = DEFAULT_SCHEDULE, now }: AssignInput): Promise<Assignment> {
  const userDir = userDataDir(learner.id);
  const seed = Math.floor(Math.random() * 0x100000000);
  let selection;
  if (templateId) {
    const template = findTemplate(templateId);
    if (!template) throw new AssignmentError("template not found", 404);
    selection = { template, items: template.items, fallback: false };
  } else {
    const state = loadLearnerState(userDir, now);
    const path = loadPath();
    // shortcut: a learner without a profile gets the most restrictive tier range (every real account has one).
    const profile = learner.profile ?? { ageBand: "under-13" as const, studyLevel: "school" as const };
    try {
      selection = selectAssignment({
        level: assignmentLevel(state, path),
        unlockedSkills: assignmentSkills(state, path),
        ageBand: profile.ageBand,
        studyLevel: profile.studyLevel,
        seed,
        excludeIds: listTemplateHistory(userDir, now),
      });
    } catch (err) {
      if (err instanceof RangeError) throw new AssignmentError(err.message, 422);
      throw err;
    }
  }
  const assignment = assignmentFromTemplate({ selection, seed, now, schedule });
  await assignNext(userDir, assignment, replace);
  return assignment;
}

// Reads an integer query parameter. Missing gives the fallback; anything out of range or not an integer is a field error.
export function intParam(sp: URLSearchParams, key: string, lo: number, hi: number, fallback: number | null, fields: Record<string, string>): number | null {
  const raw = sp.get(key);
  if (raw === null || raw === "") return fallback;
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isInteger(n) || n < lo || n > hi) {
    fields[key] = `${key} must be an integer from ${lo} to ${hi}`;
    return null;
  }
  return n;
}

export const PAGE_SIZE_DEFAULT = 50;
export const PAGE_SIZE_MAX = 100;
