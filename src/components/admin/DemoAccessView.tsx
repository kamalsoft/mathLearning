"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { DEMO_SECTIONS, type DemoAccessConfig, type DemoSection } from "@/lib/demoAccess";
import { requestJson } from "@/lib/adminView";

const LABELS: Record<DemoSection, string> = { learn: "Learn", practice: "Practice", assignments: "Assignments", report: "Report", settings: "Settings" };

// One switch per section. Switched-off sections show a lock to demo visitors and are refused by the server.
export default function DemoAccessView() {
  const uid = useId();
  const [draft, setDraft] = useState<DemoAccessConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void requestJson<DemoAccessConfig>("/api/admin/demo-access").then((r) => (r.ok ? setDraft(r.data) : setLoadError(r.error)));
  }, []);

  if (loadError) return <p role="alert" className="text-rose-300">{loadError}</p>;
  if (!draft) return <p className="text-slate-400" aria-live="polite">Loading demo access…</p>;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const r = await requestJson<DemoAccessConfig>("/api/admin/demo-access", { method: "PUT", body: JSON.stringify(draft) });
    setBusy(false);
    setMessage(r.ok ? { tone: "ok", text: "Demo access saved." } : { tone: "error", text: r.error });
  }

  return (
    <form onSubmit={save} noValidate className="space-y-6">
      <div>
        <h3 className="font-semibold text-slate-100">Demo sections</h3>
        <p className="text-sm text-slate-400">Choose which sections a demo visitor can open. Switched-off sections stay greyed out for them.</p>
      </div>
      <ul className="divide-y divide-white/10 rounded-xl bg-[#131a26] ring-1 ring-white/10">
        {DEMO_SECTIONS.map((key) => {
          const labelId = `${uid}-${key}`;
          const on = draft.sections[key];
          return (
            <li key={key} className="flex items-center justify-between gap-4 p-4">
              <span id={labelId} className="text-slate-100">{LABELS[key]}</span>
              <button type="button" role="switch" aria-checked={on} aria-labelledby={labelId} disabled={busy}
                onClick={() => setDraft((d) => d && { ...d, sections: { ...d.sections, [key]: !d.sections[key] } })}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full ring-1 ring-white/10 transition disabled:opacity-50 ${on ? "bg-sky-500" : "bg-slate-700"}`}>
                <span aria-hidden="true" className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${on ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" className={`min-h-5 text-sm ${message?.tone === "error" ? "text-rose-300" : "text-emerald-300"}`}>{message?.text}</p>
      <p className="text-sm text-slate-400">Changes apply to the next request from a demo visitor.</p>
      <div className="flex justify-end">
        <button type="submit" className="btn btn-primary min-h-10 px-5" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </form>
  );
}
