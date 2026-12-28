// Pure helpers for the Assignments UI and report. No Node or server imports: the client bundle uses this file.
import type { ErrorTag } from "@/core/types";
import type { SkillId } from "./skills";
import type { WeekPoint } from "./progressSeries";
import type { Assignment, AssignmentItem, Submission, UploadRecord } from "./assignmentTypes";
import type { Worksheet } from "./worksheet";

// Shapes returned by GET and POST routes: the stored upload file name is replaced by hasUpload.
export type ClientSubmission = Omit<Submission, "upload"> & { upload: (Omit<UploadRecord, "file"> & { hasUpload: true }) | null };
export type ClientAssignment = Assignment & { submissions: ClientSubmission[] };

// Learner-facing view: prompts and numbers only. Answers and specs are never copied into it.
export interface LearnerSheetItem { n: number; skill: SkillId; prompt: string }
export interface LearnerSheet { title: string; level: number; skills: SkillId[]; seed: number; items: LearnerSheetItem[] }

export function learnerSheet(a: Assignment): LearnerSheet {
  return {
    title: a.title,
    level: a.level,
    skills: a.skills,
    seed: a.seed,
    items: a.items.map((it) => ({ n: it.n, skill: it.skill, prompt: it.prompt })),
  };
}

// PDF builder shape (includes answers, used only when the teacher toggles the answer key on).
export function assignmentWorksheet(a: Assignment): Worksheet {
  return { title: a.title, seed: a.seed, items: a.items as AssignmentItem[] };
}

// One point per submission, oldest first. `label` is the submission date and time to the minute.
export function percentSeries(submissions: Pick<Submission, "submittedAt" | "percent">[]): WeekPoint[] {
  return [...submissions]
    .sort((x, y) => Date.parse(x.submittedAt) - Date.parse(y.submittedAt))
    .map((s) => ({ label: s.submittedAt.slice(0, 16).replace("T", " "), accuracy: s.percent / 100, medianSec: null }));
}

export function awaitingReviewCount(submissions: Pick<Submission, "status">[]): number {
  return submissions.filter((s) => s.status === "submitted").length;
}

// Plain label for an errorTag, e.g. "missed_odd_plus_5" → "Missed odd plus 5".
export function errorTagLabel(tag: ErrorTag | null): string {
  if (!tag) return "";
  const words = tag.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
