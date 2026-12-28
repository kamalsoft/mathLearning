"use client";

import { useState } from "react";
import type { LearnerState } from "@/core/types";
import type { RulesConfig } from "@/lib/rules";
import type { PathConfig } from "@/lib/path";
import { ERROR_GUIDE } from "@/content/learn";
import { sectionStatuses, type SectionStatus } from "@/lib/sections";
import ErrorModal from "../report/ErrorModal";
import FoundationsCheck from "./FoundationsCheck";

const STATUS_TONE: Record<SectionStatus["status"], string> = {
  complete: "bg-emerald-500/15 text-emerald-200 ring-emerald-400/30",
  current: "bg-sky-500/15 text-sky-200 ring-sky-400/40",
  open: "bg-sky-500/10 text-sky-200 ring-sky-400/20",
  locked: "bg-white/5 text-slate-400 ring-white/10",
};

// Vertical list of the seven sections in order. Only the current section is expanded; locked ones say what opens them.
export default function SectionPath({ state, rules, path, isDemo }: { state: LearnerState; rules: RulesConfig | undefined; path: PathConfig | undefined; isDemo: boolean }) {
  const statuses = sectionStatuses(state, rules, path, isDemo);
  return (
    <section aria-label="Learning sections" className="min-w-0 rounded-2xl bg-[#131a26] p-4 ring-1 ring-white/10 sm:p-5">
      <ol className="space-y-3">
        {statuses.map((s) => (
          <li key={s.index} aria-current={s.status === "current" ? "step" : undefined} className="rounded-xl bg-[#0f1624] p-4 ring-1 ring-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100">{s.index + 1}. {s.title}</h3>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${STATUS_TONE[s.status]}`}>{s.statusText}</span>
            </div>
            {s.status === "locked" && <p className="mt-2 text-sm text-slate-400">{s.lockedText}</p>}
            {s.status === "current" && <CurrentBody section={s} />}
          </li>
        ))}
      </ol>
    </section>
  );
}

function CurrentBody({ section }: { section: SectionStatus }) {
  const [tag, setTag] = useState<(typeof ERROR_GUIDE)[number]["tag"] | null>(null);
  if (section.index === 0) return <div className="mt-3"><FoundationsCheck /></div>;
  if (section.index === 6) {
    return (
      <div className="mt-3 space-y-3">
        <p className="text-sm text-slate-300">Each error tag has a remediation card and a three-item targeted quiz. Open the ones you keep missing.</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {ERROR_GUIDE.map((g) => (
            <li key={g.tag}>
              <button type="button" className="min-h-10 w-full rounded-lg bg-white/5 px-3 py-2 text-left text-sm text-slate-100 ring-1 ring-white/10 hover:bg-white/10" onClick={() => setTag(g.tag)}>
                <span className="block font-mono text-xs text-sky-200">{g.tag}</span>
                <span className="block text-slate-400">{g.meaning}</span>
              </button>
            </li>
          ))}
        </ul>
        {tag && <ErrorModal tag={tag} onClose={() => setTag(null)} />}
      </div>
    );
  }
  return (
    <div className="mt-3 space-y-3">
      <p className="text-sm text-slate-300">Practise this stage on the Practice tab. The section completes when every skill in it reaches the accuracy target.</p>
      <button type="button" className="btn min-h-10" onClick={() => window.dispatchEvent(new CustomEvent("studio:navigate", { detail: "practice" }))}>Go to Practice</button>
    </div>
  );
}
