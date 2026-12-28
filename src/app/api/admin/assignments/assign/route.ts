// POST (admin) { learnerId, templateId?, replace?, schedule? }: assigns one assignment to a learner.
// No templateId: the system picks from the learner's level, skills and tier. A learner with an open assignment gets 409 unless replace is true.
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { errorResponse, isUuid } from "@/lib/assignmentHttp";
import { assignToLearner, rowOf } from "@/lib/adminAssignments";
import { listPublicUsers } from "@/lib/auth/userStore";
import { nextPeriodStart, validateSchedule, ScheduleError, DEFAULT_SCHEDULE } from "@/lib/assignmentSchedule";
import { readJsonBody } from "@/lib/validateState";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const body = read.body as Record<string, unknown> | null;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "body must be an object", fields: { body: "send a JSON object" } }, { status: 422 });
  }
  const fields: Record<string, string> = {};
  const rawTemplate = body.templateId ?? null;
  if (rawTemplate !== null && (typeof rawTemplate !== "string" || rawTemplate.length > 64)) fields.templateId = "templateId must be text of at most 64 characters";
  const templateId = typeof rawTemplate === "string" ? rawTemplate : null;
  if (body.replace !== undefined && typeof body.replace !== "boolean") fields.replace = "replace must be true or false";
  let schedule = DEFAULT_SCHEDULE;
  if (body.schedule !== undefined) {
    try { schedule = validateSchedule(body.schedule); } catch (err) {
      if (err instanceof ScheduleError) Object.assign(fields, err.fields);
      else throw err;
    }
  }
  if (Object.keys(fields).length > 0) return NextResponse.json({ error: "invalid assignment", fields }, { status: 422 });

  // A malformed learner id is a bad id: 404, the same as an unknown learner.
  const learnerId = typeof body.learnerId === "string" && isUuid(body.learnerId) ? body.learnerId : null;
  const learner = learnerId ? listPublicUsers().find((u) => u.id === learnerId) : undefined;
  if (!learner) return NextResponse.json({ error: "learner not found" }, { status: 404 });
  if (learner.isDemo) return NextResponse.json({ error: "invalid assignment", fields: { learnerId: "Demo visitors cannot be assigned work" } }, { status: 422 });

  try {
    const now = new Date();
    const assignment = await assignToLearner({ learner, templateId, replace: body.replace === true, schedule, now });
    return NextResponse.json({
      assignment: rowOf(learner, { assignment, submissions: [] }),
      nextDue: nextPeriodStart(now, schedule),
      schedule,
    }, { status: 201 });
  } catch (err) {
    const res = errorResponse(err);
    if (res) return res;
    throw err;
  }
}
