// POST multipart/form-data: `answers` (JSON array of {n, submitted}) and optional `file` (JPEG/PNG/PDF, 5 MB).
// Grades the answers, stores the upload under a random name and keeps every submission (resubmission allowed).
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { gradeSubmission } from "@/lib/assignments";
import { addSubmission, getAssignment } from "@/lib/assignmentStore";
import { saveUpload, removeUpload } from "@/lib/assignmentUpload";
import { durationSeconds } from "@/lib/assignmentTracking";
import { errorResponse, isUuid, MAX_UPLOAD_REQUEST_BYTES, parseAnswers, publicSubmission } from "@/lib/assignmentHttp";
import { AssignmentError, type Submission } from "@/lib/assignmentTypes";
import { requireSubmitting } from "@/lib/auth/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSubmitting(request, "assignments");
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "assignment id must be a UUID" }, { status: 400 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_REQUEST_BYTES) {
    return NextResponse.json({ error: "request too large" }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "body must be multipart/form-data" }, { status: 400 });
  }

  let uploadFile: string | null = null;
  try {
    const assignment = getAssignment(auth.userDir, id);
    if (!assignment) return NextResponse.json({ error: "assignment not found" }, { status: 404 });

    const answers = parseAnswers(form.get("answers"));
    const grade = gradeSubmission(assignment, answers);

    const file = form.get("file");
    const upload = file instanceof File && file.size > 0
      ? saveUpload(Buffer.from(await file.arrayBuffer()), file.type, file.name)
      : null;
    uploadFile = upload?.file ?? null;

    const submittedAt = new Date().toISOString();
    const submission: Submission = {
      id: randomUUID(),
      userId: auth.user.id,
      submittedAt,
      durationSec: durationSeconds(assignment.startedAt, submittedAt),
      answers,
      score: grade.score,
      total: grade.total,
      percent: grade.percent,
      perItem: grade.perItem,
      upload,
      status: "submitted",
      teacher: { reviewedAt: null, overall: "", items: {} },
    };
    await addSubmission(auth.userDir, id, submission);
    return NextResponse.json(publicSubmission(submission), { status: 201 });
  } catch (err) {
    if (uploadFile) removeUpload(uploadFile);
    const res = errorResponse(err);
    if (res) return res;
    throw err;
  }
}
