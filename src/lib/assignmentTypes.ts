// Assignment domain types, shared by assignments.ts (pure), assignmentStore.ts (JSON file) and the API routes.
// AssignmentError carries the HTTP status the routes should return.
import type { DrillSpec, ErrorTag } from "@/core/types";
import type { SkillId } from "./skills";

export type UploadMime = "image/jpeg" | "image/png" | "application/pdf";

export interface AssignmentItem {
  n: number;
  skill: SkillId;
  spec: DrillSpec;
  prompt: string;
  answer: string;
}

export interface Assignment {
  id: string;
  title: string;
  level: number;
  skills: SkillId[];
  seed: number;
  createdAt: string;
  items: AssignmentItem[];
}

export interface SubmittedAnswer { n: number; submitted: string }

export interface UploadRecord {
  file: string;            // server-generated name under data/uploads/; never shown to clients
  mime: UploadMime;
  bytes: number;
  originalName: string;    // display name only
}

export interface ItemResult {
  n: number;
  skill: SkillId;
  submitted: string;
  expected: string;
  correct: boolean;
  errorTag: ErrorTag | null;
}

export interface TeacherReview {
  reviewedAt: string | null;
  overall: string;
  items: Record<string, string>;   // item number (as string) → note
}

export interface Submission {
  id: string;
  userId?: string;         // owner; the file route only serves uploads to this user
  submittedAt: string;
  answers: SubmittedAnswer[];
  score: number;
  total: number;
  percent: number;
  perItem: ItemResult[];
  upload: UploadRecord | null;
  status: "submitted" | "reviewed";
  teacher: TeacherReview;
}

export interface AssignmentRecord { assignment: Assignment; submissions: Submission[] }

export interface AssignmentStore { schemaVersion: 1; assignments: AssignmentRecord[] }

export class AssignmentError extends Error {
  constructor(message: string, public readonly status: 400 | 404 | 413 | 422) {
    super(message);
    this.name = "AssignmentError";
  }
}
