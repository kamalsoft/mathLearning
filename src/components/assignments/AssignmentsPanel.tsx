"use client";

import { useEffect, useState } from "react";
import { SKILL_LABEL } from "@/lib/skills";
import { downloadWorksheetPdf } from "@/lib/worksheetPdf";
import { learnerSheet, learnerWorksheet, worksheetFromKey, type AnswerKeyData, type ClientAssignment, type ClientSubmission } from "@/lib/assignmentView";
import { useAuth } from "@/components/auth/AuthProvider";
import SubmissionPanel from "./SubmissionPanel";

const NEW_COUNT = 12;
const SEED_SPACE = 4294967296; // the server accepts seeds from 0 to 2^32 - 1

// demoItems: demo visitors only; their allowed parts ('print', 'download'). Demo visitors never get the submission panel.
export default function AssignmentsPanel({ demoItems }: { demoItems?: string[] } = {}) {
  const demo = demoItems !== undefined;
  const canPrint = !demo || demoItems.includes("print");
  const canDownload = !demo || demoItems.includes("download");
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [list, setList] = useState<ClientAssignment[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [includeKey, setIncludeKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/assignments")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load failed"))))
      .then((d: { assignments: ClientAssignment[] }) => setList(d.assignments))
      .catch(() => setError("Could not load assignments."));
  }, []);

  const sorted = [...(list ?? [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const selected = sorted.find((a) => a.id === selectedId) ?? null;
  const sheet = selected ? learnerSheet(selected) : null;

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate", count: NEW_COUNT, seed: Date.now() % SEED_SPACE }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not create an assignment.");
      setList((prev) => [{ ...body, submissions: [] }, ...(prev ?? [])]);
      setSelectedId(body.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create an assignment.");
    } finally {
      setBusy(false);
    }
  };

  // Adds a new submission or replaces a reviewed one, in place.
  const onSubmissionChanged = (assignmentId: string, sub: ClientSubmission) => {
    setList((prev) => (prev ?? []).map((a) => {
      if (a.id !== assignmentId) return a;
      const exists = a.submissions.some((s) => s.id === sub.id);
      return { ...a, submissions: exists ? a.submissions.map((s) => (s.id === sub.id ? sub : s)) : [...a.submissions, sub] };
    }));
  };

  // The key comes only from the admin-only route, so the answer-key PDF is built after that fetch.
  const downloadPdf = async () => {
    if (!selected || !sheet) return;
    setError(null);
    try {
      if (includeKey && isAdmin) {
        const res = await fetch(`/api/assignments/${selected.id}/key`, { cache: "no-store" });
        if (!res.ok) throw new Error("Could not load the answer key.");
        const key = (await res.json()) as AnswerKeyData;
        await downloadWorksheetPdf(worksheetFromKey(key, selected.seed), true, `assignment-${selected.seed}-key.pdf`);
      } else {
        await downloadWorksheetPdf(learnerWorksheet(sheet), false, `assignment-${selected.seed}.pdf`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the PDF.");
    }
  };

  return (
    <section className="space-y-6" aria-label="Assignments">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#131a26] p-6 ring-1 ring-white/10">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Assignments</h2>
          <p className="text-sm text-slate-400">Each assignment is built from the skills at your current level. Print or download the sheet, complete it, then check your answers here.</p>
        </div>
        <button type="button" className="btn btn-primary min-h-10" onClick={generate} disabled={busy}>{busy ? "Creating…" : "New assignment"}</button>
      </div>

      {error && <p role="alert" className="no-print text-sm text-amber-300">{error}</p>}

      {list === null && !error && <p className="no-print text-sm text-slate-400">Loading assignments…</p>}
      {list !== null && sorted.length === 0 && (
        <p className="no-print text-sm text-slate-400">No assignments yet. Press New assignment to create one for your level.</p>
      )}

      {sorted.length > 0 && (
        <ul className="no-print grid gap-2" aria-label="Assignment list">
          {sorted.map((a) => (
            <li key={a.id}>
              <button type="button" aria-pressed={a.id === selectedId} onClick={() => { setSelectedId(a.id); setIncludeKey(false); }}
                className={`flex min-h-10 w-full flex-col gap-1 rounded-lg px-4 py-3 text-left ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${a.id === selectedId ? "bg-sky-500/15 ring-sky-400/50" : "bg-[#131a26] ring-white/10 hover:ring-sky-400/40"}`}>
                <span className="font-medium">{a.title}</span>
                <span className="text-xs text-slate-400">
                  {new Date(a.createdAt).toLocaleDateString()} · Level: Stage {a.level} · {a.submissions.length} {a.submissions.length === 1 ? "submission" : "submissions"}
                </span>
                <span className="text-xs text-slate-400">{a.skills.map((s) => SKILL_LABEL[s]).join(", ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <div className="space-y-6">
          <div className="no-print space-y-3 rounded-2xl bg-[#131a26] p-6 ring-1 ring-white/10">
            <h3 className="text-base font-semibold">{selected.title}</h3>
            <p className="text-sm">Level: Stage {selected.level}</p>
            <p className="text-sm text-slate-300">Why this level: this assignment uses the skills you have unlocked at Stage {selected.level}{" "}
              {selected.skills.length > 0 ? `(${selected.skills.map((s) => SKILL_LABEL[s]).join(", ")}).` : "."}</p>
            <div className="flex flex-wrap items-center gap-3">
              {canPrint && <button type="button" className="btn min-h-10" onClick={() => window.print()}>Print</button>}
              {canDownload && <button type="button" className="btn min-h-10" onClick={() => void downloadPdf()}>Download PDF</button>}
              {!demo && <label className="flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" checked={includeKey && isAdmin} disabled={!isAdmin} onChange={(e) => setIncludeKey(e.target.checked)} className="size-4 disabled:opacity-50" />
                Include teacher answer key in the PDF
                {!isAdmin && <span className="text-xs text-slate-400">Answer key is for the administrator.</span>}
              </label>}
            </div>
          </div>

          <article className="worksheet-print assignment-print rounded-2xl bg-[#131a26] p-6 ring-1 ring-white/10" aria-label="Learner sheet">
            <h3 className="text-xl font-semibold">{sheet?.title}</h3>
            <p className="mb-4 text-sm text-slate-400">Level: Stage {selected.level} · {selected.items.length} items</p>
            <p className="mb-6 text-sm">Name: <span className="inline-block w-72 border-b border-current" /></p>
            <ol className="space-y-5">
              {sheet?.items.map((it) => (
                <li key={it.n} className="worksheet-item font-mono">
                  <span className="mr-2">{it.n}.</span>
                  <span>{it.prompt}</span>
                  <span className="ml-3 inline-block w-48 border-b border-current align-bottom">&nbsp;</span>
                </li>
              ))}
            </ol>
          </article>

          {!demo && <div className="no-print">
            <SubmissionPanel key={selected.id} assignment={selected} onChanged={(sub) => onSubmissionChanged(selected.id, sub)} />
          </div>}
        </div>
      )}
    </section>
  );
}
