// GET (admin): the template bank. ?id=<template> returns one template with its items (answers included, admin only).
// List filters: stage, skill, tier, q (text in the id or any prompt), page, pageSize. Each row carries timesUsed.
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/guard";
import { errorResponse } from "@/lib/assignmentHttp";
import { ASSIGNMENT_BANK, TIERS, type Tier } from "@/lib/assignmentBank";
import { allLearnerRecords, findTemplate, intParam, PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX, timesUsed } from "@/lib/adminAssignments";
import { SKILL_ORDER, type SkillId } from "@/lib/skills";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Q_MAX = 80;

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = new URL(request.url).searchParams;
  try {
    const used = timesUsed(allLearnerRecords());
    const id = sp.get("id");
    if (id !== null) {
      const t = findTemplate(id);
      if (!t) return NextResponse.json({ error: "template not found" }, { status: 404 });
      return NextResponse.json({
        template: { id: t.id, stage: t.stage, skill: t.skill, tier: t.tier, variant: t.variant, timesUsed: used.get(t.id) ?? 0,
          items: t.items.map((i) => ({ n: i.n, skill: i.skill, prompt: i.prompt, answer: i.answer })) },
      });
    }

    const fields: Record<string, string> = {};
    const skill = sp.get("skill");
    if (skill && !SKILL_ORDER.includes(skill as SkillId)) fields.skill = "unknown skill";
    const tier = sp.get("tier");
    if (tier && !TIERS.includes(tier as Tier)) fields.tier = "tier must be easy, medium or hard";
    const stage = intParam(sp, "stage", 1, 5, null, fields);
    const page = intParam(sp, "page", 1, 100000, 1, fields);
    const pageSize = intParam(sp, "pageSize", 1, PAGE_SIZE_MAX, PAGE_SIZE_DEFAULT, fields);
    const q = (sp.get("q") ?? "").trim().toLowerCase();
    if (q.length > Q_MAX) fields.q = `search must be at most ${Q_MAX} characters`;
    if (Object.keys(fields).length > 0) return NextResponse.json({ error: "invalid filters", fields }, { status: 422 });

    const matched = ASSIGNMENT_BANK.filter((t) =>
      (stage === null || t.stage === stage) && (!skill || t.skill === skill) && (!tier || t.tier === tier)
      && (!q || t.id.includes(q) || t.items.some((i) => i.prompt.toLowerCase().includes(q))));
    const size = pageSize as number;
    const start = ((page as number) - 1) * size;
    const templates = matched.slice(start, start + size).map((t) => ({
      id: t.id, stage: t.stage, skill: t.skill, tier: t.tier, variant: t.variant, itemCount: t.items.length, timesUsed: used.get(t.id) ?? 0,
    }));
    return NextResponse.json({ total: matched.length, page, pageSize: size, templates });
  } catch (err) {
    const res = errorResponse(err);
    if (res) return res;
    throw err;
  }
}
