// GET: the answer key for one assignment. Admins only. Learners get 403 and never see answers.
import { NextResponse } from "next/server";
import { errorResponse, isUuid } from "@/lib/assignmentHttp";
import { findAssignment } from "@/lib/assignmentStore";
import { requireAdmin } from "@/lib/auth/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "assignment id must be a UUID" }, { status: 400 });
  try {
    const found = findAssignment(id);
    if (!found) return NextResponse.json({ error: "assignment not found" }, { status: 404 });
    const a = found.assignment;
    return NextResponse.json({
      id: a.id,
      title: a.title,
      items: a.items.map(({ n, skill, prompt, answer }) => ({ n, skill, prompt, answer })),
    });
  } catch (err) {
    const res = errorResponse(err);
    if (res) return res;
    throw err;
  }
}
