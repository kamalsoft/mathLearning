"use client";

import { useEffect, useState } from "react";
import { DEFAULT_PATH, PATH_STAGES, type PathConfig, type PathStageKey } from "@/lib/path";
import { SKILL_LABEL, type SkillId } from "@/lib/skills";
import { requestJson, moveItem, moveToStage } from "@/lib/adminView";

// Ordered skills per stage. Save sends the whole path; the server returns field errors if it is not valid.
export default function PathView() {
  const [draft, setDraft] = useState<PathConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void requestJson<PathConfig>("/api/admin/path").then((r) => (r.ok ? setDraft(r.data) : setLoadError(r.error)));
  }, []);

  if (loadError) return <p role="alert" className="text-rose-300">{loadError}</p>;
  if (!draft) return <p className="text-slate-400" aria-live="polite">Loading learning path…</p>;

  const reorder = (stage: PathStageKey, index: number, delta: -1 | 1) =>
    setDraft((d) => d && { ...d, stages: { ...d.stages, [stage]: moveItem(d.stages[stage], index, delta) } });
  const move = (skill: SkillId, to: PathStageKey) => setDraft((d) => d && moveToStage(d, skill, to));

  async function save() {
    setBusy(true);
    setMessage(null);
    const r = await requestJson<PathConfig>("/api/admin/path", { method: "PUT", body: JSON.stringify(draft) });
    setBusy(false);
    if (r.ok) { setErrors({}); setMessage({ tone: "ok", text: "Learning path saved. Next unlocks follow this order." }); return; }
    setErrors(r.fields ?? {});
    setMessage({ tone: "error", text: r.fields ? "The path is not valid. Fix the problems listed below." : r.error });
  }

  const problems = Object.entries(errors);

  return (
    <div className="space-y-6">
      <div className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-100 ring-1 ring-amber-400/30">
        Changing the path changes which skill unlocks next for every learner. Progress is kept, but the next skill follows the new order.
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn min-h-10 px-4" disabled={busy}
          onClick={() => { setDraft(DEFAULT_PATH); setErrors({}); setMessage({ tone: "ok", text: "Default path loaded. Press Save to apply it." }); }}>
          Reset to default
        </button>
        <button type="button" className="btn btn-primary min-h-10 px-5" disabled={busy} onClick={() => void save()}>
          {busy ? "Saving…" : "Save path"}
        </button>
      </div>
      <p aria-live="polite" className={message?.tone === "error" ? "text-rose-300" : "text-emerald-300"}>{message?.text}</p>
      {problems.length > 0 && (
        <ul role="alert" className="list-inside list-disc text-sm text-rose-200">
          {problems.map(([field, text]) => <li key={field}>{field}: {text}</li>)}
        </ul>
      )}

      {PATH_STAGES.map((stage) => {
        const list = draft.stages[stage];
        return (
          <section key={stage} aria-labelledby={`path-stage-${stage}`} className="space-y-2 rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10">
            <h3 id={`path-stage-${stage}`} className="font-semibold text-slate-100">Stage {stage}</h3>
            {list.length === 0 && <p className="text-sm text-slate-400">No skills in this stage yet.</p>}
            <ol className="space-y-2">
              {list.map((skill, i) => {
                const label = SKILL_LABEL[skill];
                return (
                  <li key={skill} className="flex flex-wrap items-center gap-2 rounded-lg bg-[#0b0f17] p-2 ring-1 ring-white/5">
                    <span className="mr-auto text-sm text-slate-200">{i + 1}. {label}</span>
                    <button type="button" className="btn min-h-10 px-3" disabled={i === 0} onClick={() => reorder(stage, i, -1)}>
                      Move {label} up
                    </button>
                    <button type="button" className="btn min-h-10 px-3" disabled={i === list.length - 1} onClick={() => reorder(stage, i, 1)}>
                      Move {label} down
                    </button>
                    <label className="flex items-center gap-2 text-sm text-slate-300">
                      <span>Stage</span>
                      <select aria-label={`Move ${label} to stage`} className="field min-h-10" value={stage} onChange={(e) => move(skill, e.target.value as PathStageKey)}>
                        {PATH_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </label>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
