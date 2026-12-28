// Assignments, their items, submissions with per-item answers, teacher reviews, and upload tombstones.
// Caps (50 assignments per user, 20 submissions per assignment) are enforced by triggers in 003_assignments.sql.
import type { DrillSpec, ErrorTag } from "../../../core/types";
import type { SkillId } from "../../skills";
import type { Assignment, AssignmentItem, AssignmentRecord, AssignmentTier, ItemResult, Submission, TeacherReview, UploadRecord } from "../../assignmentTypes";
import type { Db } from "../connection";

interface AssignmentRow {
  id: string; title: string; level: number; seed: number; created_at: string;
  template_id: string | null; period_key: string | null; tier: AssignmentTier | null; started_at: string | null;
}
interface SubmissionRow {
  id: string; user_id: string; submitted_at: string; score: number; total: number; percent: number; status: "submitted" | "reviewed";
  upload_file: string | null; upload_mime: UploadRecord["mime"] | null; upload_bytes: number | null; upload_original_name: string | null;
  duration_sec: number | null;
}

function loadSubmission(db: Db, row: SubmissionRow): Submission {
  const answers = db.prepare("SELECT n, submitted, expected, correct, skill_id, error_tag_id FROM submission_answers WHERE submission_id = ? ORDER BY n")
    .all(row.id) as { n: number; submitted: string; expected: string; correct: number; skill_id: SkillId; error_tag_id: ErrorTag | null }[];
  const review = db.prepare("SELECT reviewed_at, overall FROM teacher_reviews WHERE submission_id = ?").get(row.id) as { reviewed_at: string; overall: string } | undefined;
  const notes = db.prepare("SELECT n, note FROM teacher_review_items WHERE submission_id = ? ORDER BY n").all(row.id) as { n: number; note: string }[];
  const teacher: TeacherReview = review
    ? { reviewedAt: review.reviewed_at, overall: review.overall, items: Object.fromEntries(notes.map((x) => [String(x.n), x.note])) }
    : { reviewedAt: null, overall: "", items: {} };
  const upload: UploadRecord | null = row.upload_file === null ? null : {
    file: row.upload_file, mime: row.upload_mime as UploadRecord["mime"], bytes: row.upload_bytes as number, originalName: row.upload_original_name ?? "",
  };
  return {
    id: row.id,
    userId: row.user_id,
    submittedAt: row.submitted_at,
    answers: answers.map((a) => ({ n: a.n, submitted: a.submitted })),
    score: row.score,
    total: row.total,
    percent: row.percent,
    perItem: answers.map((a): ItemResult => ({ n: a.n, skill: a.skill_id, submitted: a.submitted, expected: a.expected, correct: a.correct === 1, errorTag: a.error_tag_id })),
    upload,
    status: row.status,
    teacher,
    durationSec: row.duration_sec,
  };
}

// Oldest first, as the JSON file keeps them.
export function listAssignments(db: Db, userId: string): AssignmentRecord[] {
  const rows = db.prepare(`SELECT id, title, level, seed, created_at, template_id, period_key, tier, started_at
    FROM assignments WHERE user_id = ? ORDER BY created_at, rowid`).all(userId) as AssignmentRow[];
  return rows.map((r) => {
    const skills = db.prepare("SELECT skill_id FROM assignment_skills WHERE assignment_id = ? ORDER BY position").all(r.id) as { skill_id: SkillId }[];
    const items = db.prepare("SELECT n, skill_id, spec_json, prompt, answer FROM assignment_items WHERE assignment_id = ? ORDER BY n").all(r.id) as
      { n: number; skill_id: SkillId; spec_json: string; prompt: string; answer: string }[];
    const subs = db.prepare(`SELECT id, user_id, submitted_at, score, total, percent, status, upload_file, upload_mime, upload_bytes, upload_original_name, duration_sec
      FROM submissions WHERE assignment_id = ? ORDER BY submitted_at, rowid`).all(r.id) as SubmissionRow[];
    const assignment: Assignment = {
      id: r.id, title: r.title, level: r.level, seed: r.seed, createdAt: r.created_at,
      templateId: r.template_id, periodKey: r.period_key, tier: r.tier, startedAt: r.started_at,
      skills: skills.map((s) => s.skill_id),
      items: items.map((i): AssignmentItem => ({ n: i.n, skill: i.skill_id, spec: JSON.parse(i.spec_json) as DrillSpec, prompt: i.prompt, answer: i.answer })),
    };
    return { assignment, submissions: subs.map((s) => loadSubmission(db, s)) };
  });
}

// A template-based assignment also writes its six-month history row, in the same transaction.
export function insertAssignment(db: Db, userId: string, a: Assignment): void {
  db.transaction(() => {
    db.prepare(`INSERT INTO assignments (id, user_id, title, level, seed, created_at, template_id, period_key, tier, started_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(a.id, userId, a.title, a.level, a.seed, a.createdAt, a.templateId ?? null, a.periodKey ?? null, a.tier ?? null, a.startedAt ?? null);
    if (a.templateId) recordTemplateAssigned(db, userId, a.templateId, a.createdAt);
    const sk = db.prepare("INSERT INTO assignment_skills (assignment_id, position, skill_id) VALUES (?, ?, ?)");
    a.skills.forEach((s, i) => sk.run(a.id, i, s));
    const it = db.prepare("INSERT INTO assignment_items (assignment_id, n, skill_id, spec_json, prompt, answer) VALUES (?, ?, ?, ?, ?, ?)");
    for (const i of a.items) it.run(a.id, i.n, i.skill, JSON.stringify(i.spec), i.prompt, i.answer);
  })();
}

// Writes a submission and, if it already carries a review, that review too. Per-item rows come from perItem.
export function insertSubmission(db: Db, userId: string, assignmentId: string, s: Submission): void {
  db.transaction(() => {
    const u = s.upload;
    db.prepare(`INSERT INTO submissions (id, assignment_id, user_id, submitted_at, score, total, percent, status, upload_file, upload_mime, upload_bytes, upload_original_name, duration_sec)
      VALUES (@id, @assignment_id, @user_id, @submitted_at, @score, @total, @percent, @status, @upload_file, @upload_mime, @upload_bytes, @upload_original_name, @duration_sec)`).run({
      id: s.id, assignment_id: assignmentId, user_id: s.userId ?? userId, submitted_at: s.submittedAt, score: s.score, total: s.total, percent: s.percent,
      status: s.status, upload_file: u?.file ?? null, upload_mime: u?.mime ?? null, upload_bytes: u?.bytes ?? null, upload_original_name: u?.originalName ?? null,
      duration_sec: s.durationSec ?? null,
    });
    const ans = db.prepare("INSERT INTO submission_answers (submission_id, n, submitted, expected, correct, skill_id, error_tag_id) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const r of s.perItem) ans.run(s.id, r.n, r.submitted, r.expected, r.correct ? 1 : 0, r.skill, r.errorTag ?? null);
    if (s.teacher.reviewedAt !== null) saveReview(db, s.id, s.teacher);
  })();
}

// Replaces the teacher review and marks the submission reviewed, in one transaction.
export function saveReview(db: Db, submissionId: string, t: TeacherReview): void {
  db.transaction(() => {
    db.prepare(`INSERT INTO teacher_reviews (submission_id, reviewed_at, overall) VALUES (?, ?, ?)
      ON CONFLICT(submission_id) DO UPDATE SET reviewed_at = excluded.reviewed_at, overall = excluded.overall`)
      .run(submissionId, t.reviewedAt, t.overall);
    db.prepare("DELETE FROM teacher_review_items WHERE submission_id = ?").run(submissionId);
    const note = db.prepare("INSERT INTO teacher_review_items (submission_id, n, note) VALUES (?, ?, ?)");
    for (const [n, text] of Object.entries(t.items)) note.run(submissionId, Number(n), text);
    db.prepare("UPDATE submissions SET status = 'reviewed' WHERE id = ?").run(submissionId);
  })();
}

// Upload names whose submission rows were deleted. The caller unlinks each file, then clears its tombstone.
export function pendingTombstones(db: Db): string[] {
  return (db.prepare("SELECT upload_file FROM file_tombstones ORDER BY deleted_at").all() as { upload_file: string }[]).map((r) => r.upload_file);
}

export function clearTombstone(db: Db, file: string): void {
  db.prepare("DELETE FROM file_tombstones WHERE upload_file = ?").run(file);
}

export function uploadFileNames(db: Db): string[] {
  return (db.prepare("SELECT upload_file FROM submissions WHERE upload_file IS NOT NULL").all() as { upload_file: string }[]).map((r) => r.upload_file);
}

// True when the assignment exists and belongs to the user (the submission route checks ownership this way).
export function assignmentOwned(db: Db, userId: string, assignmentId: string): boolean {
  return db.prepare("SELECT 1 AS ok FROM assignments WHERE id = ? AND user_id = ?").get(assignmentId, userId) !== undefined;
}

// Records that a template was assigned to the user. Never capped (the 50-row trigger does not touch this table).
export function recordTemplateAssigned(db: Db, userId: string, templateId: string, assignedAt: string): void {
  db.prepare("INSERT OR IGNORE INTO assignment_template_history (user_id, template_id, assigned_at) VALUES (?, ?, ?)")
    .run(userId, templateId, assignedAt);
}

// Template ids assigned to the user at or after sinceIso (ISO-8601 UTC, compared as text).
export function listTemplateHistory(db: Db, userId: string, sinceIso: string): string[] {
  return (db.prepare("SELECT DISTINCT template_id FROM assignment_template_history WHERE user_id = ? AND assigned_at >= ? ORDER BY template_id")
    .all(userId, sinceIso) as { template_id: string }[]).map((r) => r.template_id);
}

// Sets started_at only when it is still NULL (first open wins). Returns the stored value, or null when the user does not own the assignment.
export function setStartedAt(db: Db, userId: string, assignmentId: string, iso: string): string | null {
  return db.transaction(() => {
    db.prepare("UPDATE assignments SET started_at = ? WHERE id = ? AND user_id = ? AND started_at IS NULL").run(iso, assignmentId, userId);
    const row = db.prepare("SELECT started_at FROM assignments WHERE id = ? AND user_id = ?").get(assignmentId, userId) as { started_at: string | null } | undefined;
    return row?.started_at ?? null;
  })();
}

// Removes every assignment of a user. Their submissions cascade and leave upload tombstones (see sweepUploads).
export function deleteAssignments(db: Db, userId: string): void {
  db.prepare("DELETE FROM assignments WHERE user_id = ?").run(userId);
}

// Removes one assignment of a user. Callers pass only open assignments (no submissions), so no upload is orphaned.
export function deleteAssignment(db: Db, userId: string, assignmentId: string): void {
  db.prepare("DELETE FROM assignments WHERE id = ? AND user_id = ?").run(assignmentId, userId);
}
