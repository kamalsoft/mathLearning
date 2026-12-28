// PATCH { overall, items } — teacher's feedback on one submission. Sets status "reviewed".
import { NextResponse } from "next/server";
import { findAssignment, reviewSubmission } from "@/lib/assignmentStore";
import { errorResponse, isUuid, publicSubmission } from "@/lib/assignmentHttp";
import { requireAdmin } from "@/lib/auth/guard";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; sid: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sid } = await params;
  if (!isUuid(id) || !isUuid(sid)) return NextResponse.json({ error: "ids must be UUIDs" }, { status: 400 });
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  try {
    // The learner's folder owns the assignment; the admin's own folder does not.
    const found = findAssignment(id);
    if (!found) return NextResponse.json({ error: "assignment not found" }, { status: 404 });
    return NextResponse.json(publicSubmission(await reviewSubmission(found.userDir, id, sid, read.body)));
  } catch (err) {
    const res = errorResponse(err);
    if (res) return res;
    throw err;
  }
}
