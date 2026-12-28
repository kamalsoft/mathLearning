"use client";

import { useEffect, useId, useState } from "react";

type Section = { index: number; title: string; statusText: string; status: "complete" | "current" | "open" | "locked" };

// Admin control: opens the next closed section for one learner. Recorded with the admin's id and time.
export default function SectionOverride({ userId }: { userId: string }) {
  const [sections, setSections] = useState<Section[] | null>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const noteId = useId();

  const load = () => {
    fetch(`/api/admin/users/${userId}/sections`).then((r) => (r.ok ? r.json() : null))
      .then((j: { sections: Section[] } | null) => setSections(j?.sections ?? null)).catch(() => setSections(null));
  };
  useEffect(load, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sections) return null;
  const next = sections.find((s) => s.status === "locked");
  if (!next) return <p className="text-sm text-slate-400">Every section is open for this learner.</p>;

  const open = async () => {
    if (!window.confirm(`Open ${next.title} for this learner? This is recorded with your name and the time.`)) return;
    setBusy(true);
    const res = await fetch(`/api/admin/users/${userId}/sections`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ section: next.index, note }) });
    setBusy(false);
    setMessage(res.ok ? `${next.title} is open for this learner.` : "Could not open the section. Try again.");
    if (res.ok) { setNote(""); load(); }
  };

  return (
    <section aria-label="Open a section" className="space-y-2 rounded-lg bg-white/5 p-3">
      <p className="text-sm text-slate-200">Next closed section: <span className="font-medium">{next.title}</span></p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0">
          <label htmlFor={noteId} className="block text-xs text-slate-400">Note (optional)</label>
          <input id={noteId} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)}
            className="min-h-10 w-full rounded-md bg-[#0b0f17] px-3 text-sm text-slate-100 ring-1 ring-white/10 sm:w-72" />
        </div>
        <button type="button" className="btn btn-primary min-h-10" disabled={busy} onClick={() => void open()}>
          {next.index === 6 ? "Open section" : "Open next stage"}
        </button>
      </div>
      {message && <p role="status" className="text-sm text-slate-300">{message}</p>}
    </section>
  );
}
