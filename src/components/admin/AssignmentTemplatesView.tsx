"use client";

import { useEffect, useState } from "react";
import { requestJson } from "@/lib/adminView";
import { SKILL_LABEL, SKILL_ORDER, type SkillId } from "@/lib/skills";
import EmptyState from "./ui/EmptyState";
import LoadingState from "./ui/LoadingState";
import { cellClass, fieldClass } from "./assignmentAdminShared";

interface TemplateRow { id: string; stage: number; skill: SkillId; tier: string; variant: number; itemCount: number; timesUsed: number }
interface TemplatePage { total: number; page: number; pageSize: number; templates: TemplateRow[] }
interface TemplateDetail { id: string; stage: number; skill: SkillId; tier: string; variant: number; timesUsed: number; items: { n: number; skill: SkillId; prompt: string; answer: string }[] }

const PAGE_SIZE = 25;

// Template bank: filter by stage, skill, tier and text, open one template to see its items and answers.
export default function AssignmentTemplatesView() {
  const [stage, setStage] = useState("");
  const [skill, setSkill] = useState("");
  const [tier, setTier] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TemplatePage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TemplateDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (stage) params.set("stage", stage);
    if (skill) params.set("skill", skill);
    if (tier) params.set("tier", tier);
    if (q.trim()) params.set("q", q.trim());
    let live = true;
    setError(null);
    void requestJson<TemplatePage>(`/api/admin/assignments/templates?${params}`).then((res) => {
      if (!live) return;
      if (res.ok) setData(res.data);
      else setError(res.error);
    });
    return () => { live = false; };
  }, [stage, skill, tier, q, page]);

  const resetPage = (fn: () => void) => { fn(); setPage(1); };

  const toggle = async (id: string) => {
    if (openId === id) { setOpenId(null); return; }
    setOpenId(id);
    setDetail(null);
    setDetailError(null);
    const res = await requestJson<{ template: TemplateDetail }>(`/api/admin/assignments/templates?id=${encodeURIComponent(id)}`);
    if (res.ok) setDetail(res.data.template);
    else setDetailError(res.error);
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <label htmlFor="tpl-stage" className="block text-sm">Stage</label>
          <select id="tpl-stage" className={fieldClass} value={stage} onChange={(e) => resetPage(() => setStage(e.target.value))}>
            <option value="">All stages</option>
            {[1, 2, 3, 4, 5].map((s) => <option key={s} value={s}>Stage {s}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="tpl-skill" className="block text-sm">Skill</label>
          <select id="tpl-skill" className={fieldClass} value={skill} onChange={(e) => resetPage(() => setSkill(e.target.value))}>
            <option value="">All skills</option>
            {SKILL_ORDER.map((s) => <option key={s} value={s}>{SKILL_LABEL[s]}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="tpl-tier" className="block text-sm">Tier</label>
          <select id="tpl-tier" className={fieldClass} value={tier} onChange={(e) => resetPage(() => setTier(e.target.value))}>
            <option value="">All tiers</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="tpl-q" className="block text-sm">Search</label>
          <input id="tpl-q" type="search" className={fieldClass} value={q} maxLength={80} placeholder="Template id or a prompt"
            onChange={(e) => resetPage(() => setQ(e.target.value))} />
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
      {!data && !error && <LoadingState label="Loading templates…" />}
      {data && data.total === 0 && <EmptyState title="No templates match these filters" hint="Clear a filter to see more templates." />}

      {data && data.total > 0 && (
        <>
          <p className="text-sm text-slate-400" aria-live="polite">{data.total} templates</p>
          <div className="overflow-x-auto rounded-2xl bg-[#131a26] ring-1 ring-white/10">
            <table className="w-full text-left text-sm md:min-w-[720px]">
              <caption className="sr-only">Assignment templates</caption>
              <thead className="sr-only md:not-sr-only md:table-header-group">
                <tr className="text-slate-400">
                  <th scope="col" className="px-3 py-2">Template</th>
                  <th scope="col" className="px-3 py-2">Stage</th>
                  <th scope="col" className="px-3 py-2">Skill</th>
                  <th scope="col" className="px-3 py-2">Tier</th>
                  <th scope="col" className="px-3 py-2">Items</th>
                  <th scope="col" className="px-3 py-2">Times used</th>
                  <th scope="col" className="px-3 py-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {data.templates.map((t) => (
                  <tr key={t.id} className="align-top">
                    <td data-label="Template" className={`${cellClass} font-mono`}>{t.id}</td>
                    <td data-label="Stage" className={cellClass}>{t.stage}</td>
                    <td data-label="Skill" className={cellClass}>{SKILL_LABEL[t.skill]}</td>
                    <td data-label="Tier" className={`${cellClass} capitalize`}>{t.tier}</td>
                    <td data-label="Items" className={cellClass}>{t.itemCount}</td>
                    <td data-label="Times used" className={cellClass}>{t.timesUsed}</td>
                    <td className="px-2 py-2 md:px-3">
                      <button type="button" className="btn min-h-10" aria-expanded={openId === t.id} aria-controls={`tpl-items-${t.id}`} onClick={() => void toggle(t.id)}>
                        {openId === t.id ? "Hide items" : "View items"}<span className="sr-only"> for {t.id}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {openId && (
            <div id={`tpl-items-${openId}`} className="rounded-2xl bg-[#0b0f17] p-4 ring-1 ring-white/10">
              {detailError && <p role="alert" className="text-sm text-amber-300">{detailError}</p>}
              {!detail && !detailError && <LoadingState label="Loading items…" />}
              {detail && (
                <div className="space-y-3">
                  <h4 className="font-mono text-sm">{detail.id} · used {detail.timesUsed} {detail.timesUsed === 1 ? "time" : "times"}</h4>
                  <ol className="grid gap-2 sm:grid-cols-2">
                    {detail.items.map((i) => (
                      <li key={i.n} className="rounded-lg bg-[#131a26] p-3 font-mono text-sm ring-1 ring-white/10">
                        <span className="text-slate-400">{i.n}.</span> {i.prompt} <span className="text-slate-400">=</span> <span className="text-emerald-300">{i.answer}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}

          <nav aria-label="Template pages" className="flex items-center justify-between gap-3">
            <button type="button" className="btn min-h-10" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
            <span className="text-sm text-slate-400">Page {page} of {pages}</span>
            <button type="button" className="btn min-h-10" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
          </nav>
        </>
      )}
    </div>
  );
}
