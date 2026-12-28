// GET (admin): every learner's assignments with status. Filters: status, learnerId, templateId, stage, skill, tier, page, pageSize.
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { errorResponse, isUuid } from "@/lib/assignmentHttp";
import { allLearnerRecords, intParam, PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX, rowOf, type AssignmentStatus, type AssignmentRow } from "@/lib/adminAssignments";
import { SKILL_ORDER, type SkillId } from "@/lib/skills";
import { TIERS, type Tier } from "@/lib/assignmentBank";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES: readonly string[] = ["all", "open", "submitted", "reviewed"];

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = new URL(request.url).searchParams;
  const fields: Record<string, string> = {};
  const status = sp.get("status") ?? "all";
  if (!STATUSES.includes(status)) fields.status = "status must be all, open, submitted or reviewed";
  const skill = sp.get("skill");
  if (skill && !SKILL_ORDER.includes(skill as SkillId)) fields.skill = "unknown skill";
  const tier = sp.get("tier");
  if (tier && !TIERS.includes(tier as Tier)) fields.tier = "tier must be easy, medium or hard";
  const stage = intParam(sp, "stage", 1, 5, null, fields);
  const page = intParam(sp, "page", 1, 100000, 1, fields);
  const pageSize = intParam(sp, "pageSize", 1, PAGE_SIZE_MAX, PAGE_SIZE_DEFAULT, fields);
  if (Object.keys(fields).length > 0) return NextResponse.json({ error: "invalid filters", fields }, { status: 422 });

  // A malformed or unknown learner id is a bad id: 404.
  const learnerId = sp.get("learnerId");
  if (learnerId !== null && !isUuid(learnerId)) return NextResponse.json({ error: "learner not found" }, { status: 404 });
  const templateId = sp.get("templateId");

  try {
    const all = allLearnerRecords();
    if (learnerId !== null && !all.some((l) => l.learner.id === learnerId)) return NextResponse.json({ error: "learner not found" }, { status: 404 });
    const rows: AssignmentRow[] = [];
    for (const { learner, records } of all) {
      if (learnerId !== null && learner.id !== learnerId) continue;
      for (const rec of records) rows.push(rowOf(learner, rec));
    }
    const filtered = rows
      .filter((r) => status === "all" || r.status === (status as AssignmentStatus))
      .filter((r) => !templateId || r.templateId === templateId)
      .filter((r) => stage === null || r.level === stage)
      .filter((r) => !skill || r.skills.includes(skill as SkillId))
      .filter((r) => !tier || r.tier === tier)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id));
    const size = pageSize as number;
    const start = ((page as number) - 1) * size;
    return NextResponse.json({ total: filtered.length, page, pageSize: size, assignments: filtered.slice(start, start + size) });
  } catch (err) {
    const res = errorResponse(err);
    if (res) return res;
    throw err;
  }
}
