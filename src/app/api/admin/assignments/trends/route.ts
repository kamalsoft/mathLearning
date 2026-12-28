// GET (admin): completion rate, average completion time and average score, overall and per template and skill.
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { errorResponse } from "@/lib/assignmentHttp";
import { allLearnerRecords, trendRowOf } from "@/lib/adminAssignments";
import { summarizeTrends } from "@/lib/assignmentTracking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const rows = allLearnerRecords().flatMap((l) => l.records.map(trendRowOf));
    return NextResponse.json(summarizeTrends(rows));
  } catch (err) {
    const res = errorResponse(err);
    if (res) return res;
    throw err;
  }
}
