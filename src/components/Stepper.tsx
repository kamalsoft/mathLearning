"use client";

import { useEffect, useMemo, useState } from "react";
import type { DrillSpec } from "@/core/types";
import { buildSteps } from "@/lib/traceSteps";

// Interactive walkthrough: Prev / Next / Auto-play, keyboard arrows when focused.
export default function Stepper({ spec, caption }: { spec: DrillSpec; caption?: string }) {
  const steps = useMemo(() => buildSteps(spec), [spec]);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (i >= steps.length - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setI((x) => x + 1), 1200);
    return () => clearTimeout(t);
  }, [playing, i, steps.length]);

  const step = steps[i];
  const last = i === steps.length - 1;

  return (
    <figure
      className="space-y-3 rounded-xl border border-white/10 bg-[#131a26] p-4"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") setI((x) => Math.min(steps.length - 1, x + 1));
        if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
      }}
      aria-label="Step-through walkthrough (arrow keys move between steps)"
    >
      {caption && <figcaption className="text-xs text-slate-400">{caption}</figcaption>}
      <ol className="flex flex-wrap gap-1.5" aria-label="Steps">
        {steps.map((s, k) => (
          <li key={k}>
            <button
              type="button"
              onClick={() => { setPlaying(false); setI(k); }}
              aria-current={k === i ? "step" : undefined}
              className={`min-h-10 min-w-10 rounded-md px-2 text-xs ${k === i ? "bg-sky-500/30 text-sky-100" : k <= i ? "bg-white/10 text-slate-200" : "bg-white/5 text-slate-400"}`}
            >
              {k + 1}
            </button>
          </li>
        ))}
      </ol>
      <div className="min-h-24 rounded-lg bg-[#0b0f17] p-4">
        <h4 className="font-semibold text-sky-200">{step.title}</h4>
        <ul className="mt-2 space-y-1 font-mono text-sm text-slate-200">
          {step.lines.map((l, k) => <li key={k}>{l}</li>)}
        </ul>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn" onClick={() => { setPlaying(false); setI(0); }} disabled={i === 0}>Restart</button>
        <button type="button" className="btn" onClick={() => { setPlaying(false); setI((x) => Math.max(0, x - 1)); }} disabled={i === 0}>← Prev</button>
        <button type="button" className="btn btn-primary" onClick={() => { setPlaying(false); setI((x) => Math.min(steps.length - 1, x + 1)); }} disabled={last}>Next →</button>
        <button type="button" className="btn" onClick={() => setPlaying((p) => !p)} disabled={last && !playing}>{playing ? "Pause" : "Auto-play"}</button>
        <span className="ml-auto text-xs text-slate-400">Step {i + 1} of {steps.length}</span>
      </div>
    </figure>
  );
}
