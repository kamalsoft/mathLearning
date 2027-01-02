"use client";

import { useState } from "react";
import type { OutlineRow } from "@/lib/courseOutline";

// "Your path": the module list as a card with overall progress. Each module carries a status mark.
// Read-only: a click only moves to an open lesson; locked rows are text with their reason, never buttons.
// lg+ always shows the list; below lg a disclosure (labelled with the current section) opens it.
const ROW_BASE = "min-h-10 w-full rounded-md px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus)";
const TONE: Record<OutlineRow["status"], string> = {
  complete: "text-emerald-200", current: "text-sky-100", open: "text-slate-300", locked: "text-slate-400",
};
const MARK: Record<OutlineRow["status"], string> = {
  complete: "border-emerald-400/60 bg-emerald-400/15 text-emerald-200",
  current: "border-sky-400/60 bg-sky-400/15 text-sky-200",
  open: "border-white/20 text-slate-300",
  locked: "border-white/15 text-slate-400",
};
const GLYPH: Record<OutlineRow["status"], string> = { complete: "✓", current: "●", open: "○", locked: "" };

export default function CourseOutline({ rows, onOpen, currentTitle }: { rows: OutlineRow[]; onOpen: (moduleId: string, sectionIndex: number) => void; currentTitle: string }) {
  const [open, setOpen] = useState(false);
  const pick = (moduleId: string, sectionIndex: number) => { onOpen(moduleId, sectionIndex); setOpen(false); };
  const done = rows.filter((r) => r.status === "complete").length;
  const pct = rows.length > 0 ? Math.round((done / rows.length) * 100) : 0;
  return (
    <nav aria-label="Course outline" className="min-w-0 lg:sticky lg:top-6 lg:self-start">
      <button type="button" className="btn flex min-h-10 w-full items-center justify-between gap-2 lg:hidden" aria-expanded={open} aria-controls="course-outline-list"
        onClick={() => setOpen((o) => !o)}>
        <span className="truncate">Your path <span className="text-slate-400">· {currentTitle}</span></span>
        <span aria-hidden="true" className="shrink-0 text-sky-300">{open ? "▴" : "▾"}</span>
      </button>
      <div id="course-outline-list" className={`${open ? "mt-2 block" : "hidden"} card p-4 lg:block`}>
        <div className="mb-3 space-y-2">
          <div className="flex flex-col gap-0.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Your path</p>
            <p className="text-xs tabular-nums text-slate-300">{`${done} of ${rows.length} modules done`}</p>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div className="h-full rounded-full bg-sky-400" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <ol className="space-y-1">
          {rows.map((r) => (
            <li key={r.id}>
              {r.action
                ? <button type="button" onClick={() => pick(r.action!.moduleId, r.action!.sectionIndex)} className={`${ROW_BASE} hover:bg-white/5 ${TONE[r.status]}`}>
                    <ModuleLine row={r} />
                  </button>
                : <p className={`${ROW_BASE} ${TONE[r.status]}`}><ModuleLine row={r} /></p>}
              {r.lessons.length > 0 && (
                <ol className="mb-2 ml-5 mt-1 space-y-1 border-l border-white/10 pl-3">
                  {r.lessons.map((l) => (
                    <li key={l.index}>
                      {l.action
                        ? <button type="button" onClick={() => pick(l.action!.moduleId, l.action!.sectionIndex)} className={`${ROW_BASE} text-slate-300 hover:text-slate-100`}>
                            {l.index + 1}. {l.title} <span className="text-xs text-slate-400">· {l.status}</span>
                          </button>
                        : <p aria-current={l.current ? "step" : undefined} className={`${ROW_BASE} ${l.current ? "bg-sky-400/15 font-semibold text-sky-100 ring-1 ring-sky-400/40" : "text-slate-400"}`}>
                            {l.index + 1}. {l.title} <span className="text-xs font-normal text-slate-400"> · {l.status}{l.reason ? `. ${l.reason}` : ""}</span>
                          </p>}
                    </li>
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}

// One module: a status mark, then the number and title, then the status text and any locked reason.
function ModuleLine({ row }: { row: OutlineRow }) {
  return (
    <span className="flex items-start gap-3">
      <span aria-hidden="true" className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border text-xs ${MARK[row.status]}`}>
        {row.status === "locked"
          ? <svg viewBox="0 0 16 16" width="11" height="11" className="fill-current"><path d="M4 7V5a4 4 0 1 1 8 0v2h.5A1.5 1.5 0 0 1 14 8.5v5A1.5 1.5 0 0 1 12.5 15h-9A1.5 1.5 0 0 1 2 13.5v-5A1.5 1.5 0 0 1 3.5 7H4Zm2 0h4V5a2 2 0 1 0-4 0v2Z" /></svg>
          : GLYPH[row.status]}
      </span>
      <span className="min-w-0 block">
        <span className="block font-medium">{row.number}. {row.title}</span>
        <span className="block text-xs text-slate-400">{row.statusText}{row.reason ? `. ${row.reason}` : ""}</span>
      </span>
    </span>
  );
}
