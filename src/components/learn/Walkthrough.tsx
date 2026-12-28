"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { walkthroughSteps } from "@/lib/walkthrough";
import type { Stage1RuleId } from "@/lib/stage1Rules";
import { useHourlyExample } from "./useHourlyExample";

const STEP_MS = 2200;      // time per step while playing
const CATCH_UP_MS = 450;   // time per missed step during catch-up

// Teacher-style walkthrough of one Stage 1 rule on the hour's example number.
// Steps run right to left; the current column and its right neighbor are highlighted.
export default function Walkthrough({ skill, digits = 3, caption }: { skill: Stage1RuleId; digits?: number; caption?: string }) {
  const ex = useHourlyExample(skill, digits);
  const steps = useMemo(() => (ex ? walkthroughSteps(skill, ex.multiplicand) : []), [ex, skill]);
  const [shown, setShown] = useState(0);
  const [queue, setQueue] = useState<number[]>([]); // catch-up: missed steps, then the target
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const reached = useRef(0); // furthest step the learner has actually seen

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // A new example (new hour) restarts the walkthrough.
  useEffect(() => { setShown(0); setQueue([]); setPlaying(false); reached.current = 0; }, [ex?.hour, skill, digits]);

  // Catch-up: show each missed step briefly, then land on the target.
  useEffect(() => {
    if (queue.length === 0) return;
    const t = setTimeout(() => {
      setShown(queue[0]);
      reached.current = Math.max(reached.current, queue[0]);
      setQueue((q) => q.slice(1));
    }, reduced ? 0 : CATCH_UP_MS);
    return () => clearTimeout(t);
  }, [queue, reduced]);

  const catching = queue.length > 0;
  const total = steps.length;
  const last = total - 1;

  // Auto-play advances one step at a time, so it never skips anything.
  useEffect(() => {
    if (!playing || catching) return;
    if (shown >= last) { setPlaying(false); return; }
    const t = setTimeout(() => goTo(shown + 1), STEP_MS);
    return () => clearTimeout(t);
    // goTo is recreated each render but only depends on the values below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, shown, catching, last]);

  const goTo = (target: number) => {
    if (catching || target < 0 || target > last || total === 0) return;
    const missed: number[] = [];
    for (let k = reached.current + 1; k < target; k++) missed.push(k);
    if (missed.length === 0 || reduced) {
      setShown(target);
      reached.current = Math.max(reached.current, target);
    } else {
      setQueue([...missed, target]); // the learner skipped these steps: show them, then continue
    }
  };

  const step = steps[shown];
  const hour = ex?.hour;

  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowRight") { e.preventDefault(); setPlaying(false); goTo(shown + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); setPlaying(false); goTo(shown - 1); }
  };

  if (!ex || !step) {
    return <p className="rounded-xl border border-white/10 bg-[#131a26] p-4 text-sm text-slate-400">Loading this hour's example…</p>;
  }

  // Cells left to right as written: "0", then the digits. Column index i sits at position m - i.
  const cells = ex.zeroPrefixed.split("");
  const m = ex.multiplicand.toString().length;
  const colAt = (pos: number) => m - pos; // position in zeroPrefixed → column index
  const answerDigits = steps.slice(0, shown + 1).map((s) => s.write);

  return (
    <figure
      className="space-y-4 rounded-xl border border-amber-300/30 bg-amber-300/5 p-4"
      onKeyDown={onKey}
      aria-label={`Walkthrough of ×${STEP_RULE_K[skill]} on ${ex.multiplicand}`}
    >
      <figcaption className="space-y-1">
        <span className="block text-xs font-semibold uppercase tracking-wide text-amber-200">Worked example</span>
        {caption && <span className="block text-sm text-slate-300">{caption}</span>}
      </figcaption>

      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <span>Hour {hour}: example {ex.multiplicand} × {STEP_RULE_K[skill]} = {ex.answer}</span>
        <span className="ml-auto">Read right to left ←</span>
      </div>

      <div role="group" className="flex flex-wrap justify-center gap-2" aria-label={`Number ${ex.zeroPrefixed}`}>
        {cells.map((ch, pos) => {
          const col = colAt(pos);
          const isCur = col === step.index;
          const isNbr = col === step.index - 1 && step.index >= 1;
          return (
            <div key={pos} className="flex flex-col items-center gap-1">
              <span
                className={`flex h-12 w-12 items-center justify-center rounded-lg font-mono text-xl transition-colors duration-300 motion-reduce:transition-none ${
                  isCur ? "bg-sky-500/30 text-sky-100 ring-2 ring-sky-300"
                    : isNbr ? "bg-amber-500/20 text-amber-100 ring-1 ring-amber-300/60"
                    : "bg-white/5 text-slate-300"
                }`}
              >{ch}</span>
              <span className="text-xs text-slate-400">
                {isCur ? "current" : isNbr ? "right neighbor" : ch === "0" && pos === 0 ? "leading 0" : ""}
              </span>
            </div>
          );
        })}
      </div>

      {/* Live region is quiet while auto-play runs, so the screen reader does not read every step. */}
      <div className="min-h-28 border-t border-white/10 pt-4" aria-live={playing ? "off" : "polite"}>
        {catching && (
          <p className="mb-2 text-xs font-semibold text-amber-200 transition-opacity duration-300 motion-reduce:transition-none">
            Catch-up: showing the steps you skipped
          </p>
        )}
        <h4 className="font-semibold text-sky-200">Step {shown + 1} of {total}: {step.title}</h4>
        <p className="mt-2 leading-relaxed text-slate-200">{step.say}</p>
        <ul className="mt-2 space-y-1 font-mono text-xs text-slate-400">
          {step.lines.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </div>

      <div role="group" className="flex flex-wrap items-center gap-2" aria-label="Answer so far">
        <span className="text-xs text-slate-400">Answer so far (written right to left):</span>
        <span className="font-mono text-base text-emerald-200">{answerDigits.slice().reverse().join("")}</span>
        {step.carry > 0 && <span className="rounded-md bg-amber-500/20 px-2 py-1 text-xs text-amber-100">carry {step.carry} → left</span>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn min-h-10 min-w-10 focus-visible:outline-2 focus-visible:outline-sky-300" onClick={() => { setPlaying(false); goTo(shown - 1); }} disabled={shown === 0 || catching}>← Previous</button>
        <button type="button" className="btn btn-primary min-h-10 min-w-10 focus-visible:outline-2 focus-visible:outline-sky-300" onClick={() => { setPlaying(false); goTo(shown + 1); }} disabled={shown >= last || catching}>Next →</button>
        <button type="button" className="btn min-h-10 min-w-10 focus-visible:outline-2 focus-visible:outline-sky-300" onClick={() => setPlaying((p) => !p)} disabled={(shown >= last && !playing) || catching}>
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" className="btn min-h-10 min-w-10 focus-visible:outline-2 focus-visible:outline-sky-300" onClick={() => { setPlaying(false); setShown(0); reached.current = 0; setQueue([]); }} disabled={shown === 0 && !catching}>Restart</button>
        <ol className="ml-auto flex flex-wrap gap-1" aria-label="Steps">
          {steps.map((s) => (
            <li key={s.index}>
              <button type="button" onClick={() => { setPlaying(false); goTo(s.index); }}
                aria-current={s.index === shown ? "step" : undefined} disabled={catching}
                className={`min-h-10 min-w-10 rounded-md px-2 text-xs transition-colors duration-300 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-sky-300 ${s.index === shown ? "bg-sky-500/30 text-sky-100" : s.index < shown ? "bg-white/10 text-slate-200" : "bg-white/5 text-slate-400"}`}>
                <span className="sr-only">Step </span>{s.index + 1}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </figure>
  );
}

const STEP_RULE_K: Record<Stage1RuleId, number> = { x2: 2, x11: 11, x12: 12, x5: 5, x6: 6, x7: 7, x9: 9, x8: 8, x4: 4, x3: 3 };
