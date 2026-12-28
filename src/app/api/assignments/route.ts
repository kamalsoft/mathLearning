// GET: the caller's assignments without answer keys. POST {action:"generate", count?, seed?}: build one from the caller's level.
import { NextResponse } from "next/server";
import { createStudioKernel } from "@/core/studio";
import { buildAssignment, ASSIGNMENT_MAX_COUNT, ASSIGNMENT_MIN_COUNT } from "@/lib/assignments";
import { createAssignment, loadAssignments } from "@/lib/assignmentStore";
import { errorResponse, loadLearnerState, publicAssignment, publicSubmission } from "@/lib/assignmentHttp";
import { loadPath } from "@/lib/pathStore";
import { requireSection } from "@/lib/auth/guard";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireSection(request, "assignments");
  if (auth instanceof NextResponse) return auth;
  try {
    const { assignments } = loadAssignments(auth.userDir);
    return NextResponse.json({
      assignments: assignments.map((r) => ({ ...publicAssignment(r.assignment), submissions: r.submissions.map(publicSubmission) })),
    });
  } catch (err) {
    const res = errorResponse(err);
    if (res) return res;
    throw err;
  }
}

export async function POST(request: Request) {
  const auth = await requireSection(request, "assignments");
  if (auth instanceof NextResponse) return auth;
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const body = read.body as { action?: unknown; count?: unknown; seed?: unknown } | null;
  if (typeof body !== "object" || body === null || Array.isArray(body) || body.action !== "generate") {
    return NextResponse.json({ error: 'body must be { action: "generate" }' }, { status: 422 });
  }
  const count = body.count ?? undefined;
  if (count !== undefined && (!Number.isInteger(count) || (count as number) < ASSIGNMENT_MIN_COUNT || (count as number) > ASSIGNMENT_MAX_COUNT)) {
    return NextResponse.json({ error: `count must be an integer from ${ASSIGNMENT_MIN_COUNT} to ${ASSIGNMENT_MAX_COUNT}` }, { status: 422 });
  }
  const seed = body.seed === undefined ? Math.floor(Math.random() * 0x100000000) : body.seed;
  if (!Number.isInteger(seed) || (seed as number) < 0 || (seed as number) > 0xffffffff) {
    return NextResponse.json({ error: "seed must be an integer from 0 to 4294967295" }, { status: 422 });
  }

  try {
    const now = new Date();
    const state = loadLearnerState(auth.userDir, now);
    const assignment = buildAssignment({ state, count: count as number | undefined, seed: seed as number, kernel: createStudioKernel(), now, path: loadPath() });
    await createAssignment(auth.userDir, assignment);
    return NextResponse.json(publicAssignment(assignment));
  } catch (err) {
    if (err instanceof RangeError) return NextResponse.json({ error: err.message }, { status: 422 });
    const res = errorResponse(err);
    if (res) return res;
    throw err;
  }
}
