// Shared client helpers for the admin Assignments screen. No server imports.
import { requestJson } from "@/lib/adminView";
import type { AdminUser } from "@/lib/adminView";
import type { AssignmentStatus } from "@/lib/adminAssignments";
import type { SkillId } from "@/lib/skills";
import type { Tier } from "@/lib/assignmentBank";

export const cellClass = "block px-2 py-2 md:table-cell md:px-3 md:py-2 before:block before:text-xs before:text-slate-400 before:content-[attr(data-label)] md:before:content-none";
export const fieldClass = "field min-h-10 w-full";

export const STATUS_TEXT: Record<AssignmentStatus, string> = { open: "Open", submitted: "Submitted", reviewed: "Reviewed" };

// One row of GET /api/admin/assignments (mirrors AssignmentRow on the server).
export interface AdminAssignmentRow {
  id: string; learnerId: string; learnerName: string; learnerEmail: string; title: string; level: number;
  skills: SkillId[]; templateId: string | null; tier: Tier | null; periodKey: string | null; createdAt: string;
  startedAt: string | null; status: AssignmentStatus; submissionCount: number; percent: number | null; durationSec: number | null;
}

export const dur = (sec: number | null | undefined) => {
  if (sec === null || sec === undefined) return "Not recorded";
  const m = Math.floor(sec / 60);
  return `${m}:${String(sec % 60).padStart(2, "0")}`;
};

export const pct = (v: number | null | undefined, digits = 0) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(digits)}%`);

// Loads every page of GET /api/admin/assignments (100 per page) so the learner status view sees all rows.
export async function loadAllAssignmentRows() {
  const rows: AdminAssignmentRow[] = [];
  for (let page = 1; ; page++) {
    const res = await requestJson<{ total: number; assignments: AdminAssignmentRow[] }>(`/api/admin/assignments?pageSize=100&page=${page}`);
    if (!res.ok) return res;
    rows.push(...res.data.assignments);
    if (rows.length >= res.data.total || res.data.assignments.length === 0) return { ok: true as const, data: rows };
  }
}

// Learners the admin can assign to: approved or pending learner accounts, not demo visitors.
export async function loadLearners() {
  const res = await requestJson<{ users: AdminUser[] }>("/api/admin/users");
  if (!res.ok) return res;
  return { ok: true as const, data: res.data.users.filter((u) => u.role === "learner" && !u.isDemo) };
}
