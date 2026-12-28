"use client";

import { useState } from "react";
import type { ClientSubmission } from "@/lib/assignmentView";
import { errorTagLabel } from "@/lib/assignmentView";

const OVERALL_MAX = 1000;
const ITEM_NOTE_MAX = 500;

// Teacher's notes for one submission. Only wrong items get a note field. Remount (key) per submission.
export default function TeacherReview({ assignmentId, submission, onSaved }: {
  assignmentId: string;
  submission: ClientSubmission;
  onSaved: (s: ClientSubmission) => void;
}) {
  const [overall, setOverall] = useState(submission.teacher.overall);
  const [notes, setNotes] = useState<Record<string, string>>({ ...submission.teacher.items });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const wrong = submission.perItem.filter((r) => !r.correct);

  const save = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    const items = Object.fromEntries(Object.entries(notes).filter(([, text]) => text.trim() !== ""));
    try {
      const res = await fetch(`/api/assignments/${assignmentId}/submissions/${submission.id}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overall, items }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not save the review.");
      onSaved(body as ClientSubmission);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the review.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Teacher review" className="space-y-4 rounded-xl bg-[#0b0f17] p-4 ring-1 ring-white/10">
      <h3 className="text-base font-semibold">Teacher review</h3>
      <p className="text-sm text-slate-400">Write corrections in plain sentences. The learner sees these notes after you save.</p>
      <label className="block space-y-1 text-sm">
        Overall note ({overall.length}/{OVERALL_MAX})
        <textarea className="field min-h-24 w-full" maxLength={OVERALL_MAX} value={overall} onChange={(e) => setOverall(e.target.value)} />
      </label>
      {wrong.length === 0 ? (
        <p className="text-sm text-slate-400">All items are correct, so no item notes are needed.</p>
      ) : (
        wrong.map((r) => (
          <div key={r.n} className="space-y-1 text-sm">
            <p className="text-slate-300">Item {r.n}: expected <span className="font-mono">{r.expected}</span>{r.errorTag ? `, error: ${errorTagLabel(r.errorTag)}` : ""}</p>
            <label className="block space-y-1">
              Note for item {r.n} ({(notes[String(r.n)] ?? "").length}/{ITEM_NOTE_MAX})
              <textarea className="field min-h-20 w-full" maxLength={ITEM_NOTE_MAX} placeholder="Correction: the units column should be 6, not 5."
                value={notes[String(r.n)] ?? ""} onChange={(e) => setNotes({ ...notes, [String(r.n)]: e.target.value })} />
            </label>
          </div>
        ))
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary min-h-10" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save review"}</button>
        {saved && <p role="status" className="text-sm text-emerald-300">Saved. Status: Reviewed.</p>}
      </div>
      {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
    </section>
  );
}
