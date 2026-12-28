// GET (admin) → one learner's report: progress, composite index, quiz attempts and assignment submissions.
import { NextResponse } from "next/server";
import { authErrorResponse, requireAdmin } from "@/lib/auth/guard";
import { findUserById, toPublic } from "@/lib/auth/userStore";
import { userDataDir } from "@/lib/apiPaths";
import { buildAdminReport } from "@/lib/adminReport";
import { loadPath } from "@/lib/pathStore";
import { loadUserData } from "@/lib/userData";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const user = UUID.test(id) ? findUserById(id) : undefined;
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  try {
    const data = loadUserData(userDataDir(user.id));
    const report = buildAdminReport({ user: toPublic(user), state: data.state, attempts: data.attempts, assignments: data.assignments, now: new Date(), path: loadPath() });
    return NextResponse.json(report);
  } catch (err) {
    const res = authErrorResponse(err);
    if (res) return res;
    throw err;
  }
}
