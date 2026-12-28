"use client";

import { useState } from "react";
import type { OutlineRow } from "@/lib/courseOutline";

// Read-only course outline. A click only moves to an open lesson; locked rows are text with their reason, never buttons.
// Heading and disclosure: lg+ always shows the list; below lg the disclosure labelled "Course outline" opens it.
const ROW_BASE = "min-h-10 w-full rounded-md px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus)";
const TONE: Record<OutlineRow["status"], string> = {
  complete: "text-emerald-300", current: "text-sky-200", open: "text-slate-300", locked: "text-slate-500",
};

export default function CourseOutline({ rows, onOpen, currentTitle }: { rows: OutlineRow[]; onOpen: (moduleId: string, sectionIndex: number) => void; currentTitle: string }) {
  const [open, setOpen] = useState(false);
  const pick = (moduleId: string, sectionIndex: number) => { onOpen(moduleId, sectionIndex); setOpen(false); };
  return (
    <nav aria-label="Course outline" className="min-w-0 lg:sticky lg:top-6 lg:self-start">
      <button type="button" className="btn flex min-h-10 w-full items-center justify-between gap-2 lg:hidden" aria-expanded={open} aria-controls="course-outline-list"
        onClick={() => setOpen((o) => !o)}>
        <span className="truncate">Course outline <span className="text-slate-400">· {currentTitle}</span></span>
        <span aria-hidden="true" className="shrink-0 text-sky-300">{open ? "▴" : "▾"}</span>
      </button>
      <div id="course-outline-list" className={`${open ? "mt-2 block" : "hidden"} lg:block`}>
        <p className="px-3 pb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Course outline</p>
        <ol className="space-y-1">
          {rows.map((r) => (
            <li key={r.id}>
              {r.action
                ? <button type="button" onClick={() => pick(r.action!.moduleId, r.action!.sectionIndex)} className={`${ROW_BASE} hover:bg-white/5 ${TONE[r.status]}`}>
                    <ModuleLine row={r} />
                  </button>
                : <p className={`${ROW_BASE} ${TONE[r.status]}`}><ModuleLine row={r} /></p>}
              {r.lessons.length > 0 && (
                <ol className="mb-2 ml-4 mt-1 space-y-1 border-l border-white/10 pl-2">
                  {r.lessons.map((l) => (
                    <li key={l.index}>
                      {l.action
                        ? <button type="button" onClick={() => pick(l.action!.moduleId, l.action!.sectionIndex)} className={`${ROW_BASE} text-slate-400 hover:text-slate-200`}>
                            {l.index + 1}. {l.title} <span className="text-xs text-slate-500">· {l.status}</span>
                          </button>
                        : <p aria-current={l.current ? "step" : undefined} className={`${ROW_BASE} ${l.current ? "bg-white/10 font-semibold text-slate-50" : "text-slate-500"}`}>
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

// One line per module: number, title, status text, and the locked reason when there is one.
function ModuleLine({ row }: { row: OutlineRow }) {
  return (
    <span className="block">
      <span className="font-medium">{row.number}. {row.title}</span>
      <span className="block text-xs text-slate-400">{row.statusText}{row.reason ? `. ${row.reason}` : ""}</span>
    </span>
  );
}
