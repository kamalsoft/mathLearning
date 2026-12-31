"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { DEMO_ITEM_CATALOG, DEMO_SECTIONS, DEFAULT_DEMO_ITEMS, type DemoAccessConfig, type DemoSection } from "@/lib/demoAccess";
import { requestJson } from "@/lib/adminView";
import PageHeader from "./ui/PageHeader";
import StatCard, { StatGrid } from "./ui/StatCard";
import LoadingState from "./ui/LoadingState";
import Toast from "./ui/Toast";
import SubmitButton from "@/components/ui/SubmitButton";

// Plain-language copy for the admin: what each section is and what a visitor can do in it.
const COPY: Record<DemoSection, { title: string; what: string; pick: string; off: string }> = {
  learn: { title: "Learn", what: "Lessons and worked examples.", pick: "Which lessons a visitor can read", off: "Visitors see a lock on this tab." },
  practice: { title: "Practice", what: "Drills that build mental maths skills.", pick: "Which skills a visitor can practise", off: "Visitors see a lock on this tab." },
  assignments: { title: "Assignments", what: "Printable worksheets. Visitors can print or download them, but cannot submit answers.", pick: "What a visitor can do with a worksheet", off: "Visitors see a lock on this tab." },
  report: { title: "Report", what: "Progress, mastery and history views.", pick: "Which parts of the report a visitor sees", off: "Visitors see a lock on this tab." },
  settings: { title: "Settings", what: "Theme and account details.", pick: "What a visitor can change", off: "Visitors see a lock on this tab." },
};

const sameItems = (a: DemoAccessConfig, b: DemoAccessConfig | null) =>
  b !== null && DEMO_SECTIONS.every((s) => a.sections[s] === b.sections[s] && a.items[s].join() === b.items[s].join());

// One card per section. Each card has a plain switch, a count of what visitors see, and the items to tick when it is on.
export default function DemoAccessView() {
  const uid = useId();
  const [draft, setDraft] = useState<DemoAccessConfig | null>(null);
  const [saved, setSaved] = useState<DemoAccessConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void requestJson<DemoAccessConfig>("/api/admin/demo-access").then((r) => {
      if (!r.ok) return setLoadError(r.error);
      setDraft(r.data);
      setSaved(r.data);
    });
  }, []);

  if (loadError) return <p role="alert" className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-200 ring-1 ring-rose-400/30">{loadError}</p>;
  if (!draft || !saved) return <LoadingState label="Loading demo access…" />;

  const dirty = !sameItems(draft, saved);
  const openCount = DEMO_SECTIONS.filter((s) => draft.sections[s]).length;

  function toggleSection(section: DemoSection) {
    setMessage(null);
    setDraft((d) => d && { ...d, sections: { ...d.sections, [section]: !d.sections[section] } });
  }

  function toggleItem(section: DemoSection, id: string) {
    setMessage(null);
    setDraft((d) => {
      if (!d) return d;
      const current = d.items[section];
      const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
      return { ...d, items: { ...d.items, [section]: next } };
    });
  }

  function selectAll(section: DemoSection) {
    setMessage(null);
    setDraft((d) => d && { ...d, items: { ...d.items, [section]: DEFAULT_DEMO_ITEMS[section] } });
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const r = await requestJson<DemoAccessConfig>("/api/admin/demo-access", { method: "PUT", body: JSON.stringify(draft) });
    setBusy(false);
    if (r.ok) {
      setSaved(draft);
      setMessage({ tone: "ok", text: "Saved. Visitors see the new choices on their next click." });
    } else {
      setMessage({ tone: "error", text: r.error });
    }
  }

  return (
    <form onSubmit={save} noValidate className="space-y-6 pb-24">
      <PageHeader title="Demo visitor access" description="Decide what a visitor can try before they sign up. Turn a section on, then tick the parts they should see." />
      <StatGrid>
        <StatCard label="Sections open" value={`${openCount} of ${DEMO_SECTIONS.length}`} hint="Visible to visitors" />
        <StatCard label="Unsaved changes" value={dirty ? "Yes" : "No"} />
      </StatGrid>

      <ul className="grid gap-4">
        {DEMO_SECTIONS.map((key) => {
          const on = draft.sections[key];
          const labelId = `${uid}-${key}-title`;
          const items = DEMO_ITEM_CATALOG[key];
          const shown = draft.items[key].length;
          return (
            <li key={key} className={`rounded-2xl p-5 ring-1 transition-colors motion-reduce:transition-none ${on ? "bg-[#131a26] ring-sky-400/40" : "bg-[#0f1624] ring-white/10"}`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <h4 id={labelId} className="font-semibold text-slate-100">{COPY[key].title}</h4>
                  <p className="text-sm text-slate-400">{COPY[key].what}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`text-sm font-medium ${on ? "text-sky-200" : "text-slate-400"}`}>{on ? "Visible to visitors" : "Locked for visitors"}</span>
                  <button type="button" role="switch" aria-checked={on} aria-labelledby={labelId} disabled={busy}
                    onClick={() => toggleSection(key)}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full ring-1 ring-white/10 transition-colors motion-reduce:transition-none disabled:opacity-50 [outline-offset:2px] focus-visible:[outline:2px_solid_var(--focus)] ${on ? "bg-sky-500" : "bg-slate-600"}`}>
                    <span aria-hidden="true" className={`inline-block size-5 transform rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${on ? "translate-x-6" : "translate-x-1"}`} />
                  </button>
                </div>
              </div>

              {!on && <p className="mt-3 text-xs text-slate-400">{COPY[key].off}</p>}

              {on && (
                <fieldset className="mt-4 space-y-3 border-t border-white/10 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <legend className="text-sm text-slate-200">{COPY[key].pick}</legend>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-slate-400">{shown} of {items.length} shown</span>
                      <button type="button" className="min-h-10 rounded px-2 font-medium text-sky-300 underline-offset-2 hover:underline disabled:opacity-50 [outline-offset:2px] focus-visible:[outline:2px_solid_var(--focus)]" disabled={busy || shown === items.length}
                        onClick={() => selectAll(key)}>Select all</button>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {items.map((item) => {
                      const box = `${uid}-${key}-${item.id}`;
                      const checked = draft.items[key].includes(item.id);
                      const last = checked && shown === 1;
                      return (
                        <label key={item.id} htmlFor={box}
                          className={`flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm ring-1 transition-colors motion-reduce:transition-none ${checked ? "bg-sky-500/10 text-slate-100 ring-sky-400/40" : "text-slate-300 ring-white/10 hover:text-slate-100"} ${last || busy ? "cursor-not-allowed opacity-80" : ""}`}>
                          <input id={box} type="checkbox" className="size-4 accent-sky-500" checked={checked} disabled={busy || last} onChange={() => toggleItem(key, item.id)} />
                          <span>{item.label}</span>
                        </label>
                      );
                    })}
                  </div>
                  <p className="text-xs text-slate-400">At least one item stays ticked. Switch the section off to hide it completely.</p>
                </fieldset>
              )}
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[color-mix(in_srgb,var(--bg)_95%,transparent)] p-4 ring-1 ring-white/10 backdrop-blur">
        <p role="status" aria-live="polite" className={`text-sm ${dirty ? "font-medium text-amber-200" : "text-slate-400"}`}>
          {dirty ? "You have unsaved changes." : "All changes saved."}
        </p>
        <div className="flex gap-2">
          <button type="button" className="btn min-h-10" disabled={!dirty || busy} onClick={() => { setDraft(saved); setMessage(null); }}>Discard</button>
          <SubmitButton busy={busy} label="Save changes" busyLabel="Saving…" disabled={!dirty} className="min-h-10 px-5" />
        </div>
      </div>
      <Toast message={message?.text ?? null} tone={message?.tone ?? "ok"} onDismiss={() => setMessage(null)} />
    </form>
  );
}
