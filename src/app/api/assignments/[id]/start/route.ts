// POST: records when the learner first opens an assignment. First open wins; later calls return the same startedAt.
import { NextResponse } from "next/server";
import { errorResponse, isUuid } from "@/lib/assignmentHttp";
import { startAssignment } from "@/lib/assignmentStore";
import { requireSubmitting } from "@/lib/auth/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSubmitting(request, "assignments");
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "assignment id must be a UUID" }, { status: 400 });
  try {
    const startedAt = await startAssignment(auth.userDir, id, new Date().toISOString());
    return NextResponse.json({ startedAt });
  } catch (err) {
    const res = errorResponse(err);
    if (res) return res;
    throw err;
  }
}
