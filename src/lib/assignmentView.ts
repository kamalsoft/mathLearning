// Pure helpers for the Assignments UI and report. No Node or server imports: the client bundle uses this file.
import type { ErrorTag } from "@/core/types";
import type { SkillId } from "./skills";
import type { WeekPoint } from "./progressSeries";
import type { Assignment, Submission, UploadRecord } from "./assignmentTypes";
import type { PdfWorksheet } from "./worksheetPdf";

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

// Answer-key data from the admin-only GET /api/assignments/[id]/key route. Learners never receive answers.
export interface AnswerKeyData { id: string; title: string; items: { n: number; skill: SkillId; prompt: string; answer: string }[] }

// Admin PDF: the sheet plus answer-key pages built from key data.
export function worksheetFromKey(key: AnswerKeyData, seed: number): PdfWorksheet {
  return { title: key.title, seed, items: key.items.map((it) => ({ n: it.n, prompt: it.prompt, answer: it.answer })) };
}

// Learner PDF: prompts only. Items carry no answer property at all.
export function learnerWorksheet(sheet: LearnerSheet): PdfWorksheet {
  return { title: sheet.title, seed: sheet.seed, items: sheet.items.map(({ n, prompt }) => ({ n, prompt })) };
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
