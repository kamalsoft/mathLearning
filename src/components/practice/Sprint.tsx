"use client";

import { useEffect, useRef, useState } from "react";
import { useStudio } from "../StudioProvider";
import AnswerEditor from "../AnswerEditor";
import { SKILL_LABEL, SKILL_STAGE, type SkillId } from "@/lib/skills";
import { weekOf } from "@/lib/state";
import { mulberry32 } from "@/lib/drillGen";
import { generateValidated } from "@/core/studio";
import { gradeAnswer } from "@/lib/grading";
import { needsMod9Panel, mod9PanelLines, promptText } from "@/lib/prompt";
import { SPRINT_MAX_ITEMS, SPRINT_SECONDS, sprintSummary } from "@/lib/sprint";
import type { DrillSpec } from "@/core/types";
import type { QuizItemResult } from "@/lib/reportScoring";

type Phase = "idle" | "running" | "done";
interface Done { items: QuizItemResult[]; saved: "saving" | "saved" | "error" }

// Timed sprint: practice only. Answers are graded by gradeAnswer and never reach the progress reducer.
export default function Sprint() {
  const { state, kernel } = useStudio();
  const [skill, setSkill] = useState<SkillId | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [endsAt, setEndsAt] = useState(0);
  const [remaining, setRemaining] = useState(SPRINT_SECONDS);
  const [spec, setSpec] = useState<DrillSpec | null>(null);
  const [value, setValue] = useState("");
  const [mod9Ticked, setMod9Ticked] = useState(false);
  const [count, setCount] = useState(0);
  const [done, setDone] = useState<Done | null>(null);
  const itemsRef = useRef<QuizItemResult[]>([]);
  const startedRef = useRef(0);
  const rngRef = useRef(mulberry32(1));
  if (!state) return null;

  const chosen = skill ?? state.activeSkill;
  const week = weekOf(state, new Date());
  const mod9 = (s: SkillId) => SKILL_STAGE[s] >= 2 || week >= 3;

  const nextItem = (s: SkillId) => {
    setSpec(generateValidated(s, rngRef.current, kernel));
    setValue("");
    setMod9Ticked(false);
    startedRef.current = Date.now();
  };

  const start = () => {
    rngRef.current = mulberry32(Date.now() & 0xffffffff);
    itemsRef.current = [];
    setCount(0);
    setDone(null);
    setRemaining(SPRINT_SECONDS);
    setEndsAt(Date.now() + SPRINT_SECONDS * 1000);
    setPhase("running");
    nextItem(chosen);
  };

  // Timer: finishes once, when the 60 seconds run out, and saves the sprint as a quiz attempt.
  useEffect(() => {
    if (phase !== "running") return;
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemaining(left);
      if (left > 0) return;
      clearInterval(id);
      setPhase("done");
      const items = itemsRef.current.slice(0, SPRINT_MAX_ITEMS);
      if (items.length === 0) { setDone({ items, saved: "error" }); return; }
      setDone({ items, saved: "saving" });
      fetch("/api/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "quiz", items }) })
        .then((r) => { if (!r.ok) throw new Error(String(r.status)); setDone({ items, saved: "saved" }); })
        .catch(() => setDone({ items, saved: "error" }));
    }, 250);
    return () => clearInterval(id);
  }, [phase, endsAt]);

  const submit = () => {
    if (!spec || value.trim() === "" || (needsMod9Panel(spec) && mod9(spec.skill) && !mod9Ticked)) return;
    const g = gradeAnswer(spec, value);
    itemsRef.current = [...itemsRef.current, {
      skill: spec.skill, correct: g.correct, latencyMs: Date.now() - startedRef.current,
      errorTag: g.errorTag, expected: g.expected, submitted: value,
    }];
    setCount(itemsRef.current.length);
    nextItem(chosen);
  };

  const summary = done ? sprintSummary(done.items) : null;
  const needMod9 = !!spec && needsMod9Panel(spec) && mod9(spec.skill);

  return (
    <section aria-label="Timed sprint" className="rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">Timed sprint · 60 seconds · no hints</p>
          <p className="mt-1 text-sm text-slate-300">As many items as you can in one minute. Results are saved as a quiz attempt.</p>
        </div>
        {phase !== "running" && (
          <div className="flex items-end gap-2">
            <label className="text-sm text-slate-400">Skill
              <select className="field mt-1 min-h-10 block" value={chosen} onChange={(e) => setSkill(e.target.value as SkillId)} aria-label="Sprint skill">
                {state.unlocked.map((s) => <option key={s} value={s}>{SKILL_LABEL[s]}</option>)}
              </select>
            </label>
            <button type="button" className="btn btn-primary min-h-10" onClick={start}>Start sprint</button>
          </div>
        )}
      </div>

      {phase === "running" && spec && (
        <div className="space-y-3">
          <p className="text-sm text-slate-300" role="timer" aria-live="off">{remaining}s left · {count} answered</p>
          <p className="font-mono text-2xl text-slate-100">{promptText(spec)}</p>
          {needMod9 && (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/5 p-3 text-sm text-amber-100">
              <p className="font-semibold">Mod-9 check (required at this stage)</p>
              <ul className="mt-1 font-mono text-xs text-amber-200/80">{mod9PanelLines(spec).map((l) => <li key={l}>{l}</li>)}</ul>
              <label className="mt-2 flex items-center gap-2">
                <input type="checkbox" checked={mod9Ticked} onChange={(e) => setMod9Ticked(e.target.checked)} />
                I checked the answer against these residues
              </label>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <AnswerEditor spec={spec} value={value} onChange={setValue} onEnter={submit} />
            <button type="button" className="btn btn-primary min-h-10" onClick={submit}
              disabled={value.trim() === "" || (needMod9 && !mod9Ticked)}>Submit</button>
          </div>
        </div>
      )}

      {phase === "done" && summary && done && (
        <div role="status" className="space-y-2 text-sm">
          <p className="text-lg font-semibold">Sprint over: {summary.correct} of {summary.answered} correct</p>
          <p className="text-slate-300">Accuracy {Math.round(summary.accuracy * 100)}% · average {summary.avgSec} s per item</p>
          <p className="text-slate-400">
            {done.saved === "saving" && "Saving attempt…"}
            {done.saved === "saved" && "Saved as a quiz attempt. See the Report tab."}
            {done.saved === "error" && (done.items.length === 0 ? "No items answered, so nothing was saved." : "Could not save the attempt. Try again later.")}
          </p>
        </div>
      )}
    </section>
  );
}
