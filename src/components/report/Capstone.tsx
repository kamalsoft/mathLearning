"use client";

import { useEffect, useRef, useState } from "react";
import type { DrillSpec, LearnerState } from "@/core/types";
import { useStudio } from "../StudioProvider";
import DrillRunner, { type DrillOutcome } from "../DrillRunner";
import { mulberry32 } from "@/lib/drillGen";
import { gradeAnswer, expectedAnswer } from "@/lib/grading";
import { TAG_SKILLS } from "@/lib/errorSkills";
import { SKILL_STAGE, SKILL_LABEL, type SkillId } from "@/lib/skills";
import { buildSnapshot, snapshotMarkdown } from "@/lib/exportReport";
import type { AttemptSummary, QuizItemResult } from "@/lib/reportScoring";
import { generateValidated } from "@/core/studio";
import type { HookKernel } from "@/core/hookKernel";

const ITEMS = 10;
const LIMIT_MS = 8 * 60 * 1000;

// Weighted by errorCounts: skills that match an open error tag appear more often.
export function weightedPlan(state: LearnerState, seed: number, kernel: HookKernel): { skill: SkillId; spec: DrillSpec }[] {
  const rng = mulberry32(seed);
  const skills = state.unlocked;
  const weights = skills.map((s) => 1 + Object.entries(TAG_SKILLS).reduce((sum, [tag, list]) =>
    sum + (list.includes(s) ? (state.openErrorTags[tag as keyof typeof TAG_SKILLS] ?? 0) : 0), 0));
  const total = weights.reduce((a, b) => a + b, 0);
  return Array.from({ length: ITEMS }, () => {
    let r = rng() * total;
    let idx = 0;
    while (idx < skills.length - 1 && r >= weights[idx]) { r -= weights[idx]; idx++; }
    const skill = skills[idx];
    return { skill, spec: generateValidated(skill, rng, kernel) };
  });
}

type Phase = "idle" | "running" | "done";

// Timed, no hints, no per-item progress change. Scored once, saved as a quiz attempt.
export default function Capstone({ week }: { week: number }) {
  const { state, kernel } = useStudio();
  const [phase, setPhase] = useState<Phase>("idle");
  const [plan, setPlan] = useState<{ skill: SkillId; spec: DrillSpec }[]>([]);
  const [index, setIndex] = useState(0);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(0);
  const [summary, setSummary] = useState<AttemptSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const resultsRef = useRef<QuizItemResult[]>([]);
  const startedAt = useRef(0);
  const finishedRef = useRef(false); // finish() runs at most once per attempt (interval and Finish button can both fire)
  const itemStart = useRef(0);

  const finish = async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const answered = resultsRef.current;
    const rest = plan.slice(answered.length).map((p) => ({
      skill: p.skill, correct: false, latencyMs: LIMIT_MS, errorTag: null, expected: expectedAnswer(p.spec), submitted: "",
    }));
    const items = [...answered, ...rest];
    setPhase("done");
    try {
      const res = await fetch("/api/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "quiz", items }) });
      if (!res.ok) throw new Error((await res.json()).error ?? `HTTP ${res.status}`);
      setSummary((await res.json()) as AttemptSummary);
    } catch (err) {
      setError(`Could not save the attempt: ${err instanceof Error ? err.message : "error"}`);
    }
  };

  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= deadline) void finish();
    }, 500);
    return () => clearInterval(t);
    // finish reads refs and the current plan; re-subscribing on phase/deadline is enough
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, deadline]);

  if (!state) return null;

  const start = () => {
    const seed = Date.now() & 0xffffffff;
    setPlan(weightedPlan(state, seed, kernel));
    resultsRef.current = [];
    finishedRef.current = false;
    setIndex(0);
    setSummary(null);
    setError(null);
    startedAt.current = Date.now();
    setDeadline(Date.now() + LIMIT_MS);
    setNow(Date.now());
    itemStart.current = Date.now();
    setPhase("running");
  };

  const remaining = phase === "running" ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
  const current = phase === "running" ? plan[index] : null;
  const mod9Required = current ? SKILL_STAGE[current.skill] >= 2 || week >= 3 : false;

  return (
    <section className="space-y-4 rounded-2xl bg-[#131a26] p-5 ring-1 ring-white/10" aria-label="Adaptive capstone quiz">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Adaptive capstone</h3>
          <p className="text-sm text-slate-400">{ITEMS} mixed items, 8 minutes, no hints. Skills with open error tags come up more often. Progress does not change; the attempt is saved.</p>
        </div>
        {phase === "running" && <span className="font-mono text-lg text-amber-200" aria-live="polite">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</span>}
        {phase !== "running" && <button type="button" className="btn btn-primary" onClick={start}>{phase === "done" ? "Start a new attempt" : "Start capstone"}</button>}
      </div>

      {phase === "running" && current && (
        <div className="space-y-2">
          <p className="text-xs text-slate-400">Item {index + 1} of {ITEMS} · {SKILL_LABEL[current.skill]}</p>
          <DrillRunner
            key={index}
            spec={current.spec}
            mod9Required={mod9Required}
            allowHints={false}
            nextLabel={index === ITEMS - 1 ? "Finish" : "Next item →"}
            onAnswer={(a): DrillOutcome => {
              const grade = gradeAnswer(current.spec, a.submitted);
              resultsRef.current = [...resultsRef.current, {
                skill: current.skill, correct: grade.correct, latencyMs: Date.now() - itemStart.current,
                errorTag: grade.errorTag, expected: grade.expected, submitted: a.submitted,
              }];
              return { grade, remediation: null };
            }}
            onNext={() => {
              itemStart.current = Date.now();
              if (index + 1 >= ITEMS) void finish();
              else setIndex((i) => i + 1);
            }}
          />
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

      {phase === "done" && summary && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Accuracy" value={`${Math.round(summary.accuracy * 100)}%`} />
            <Stat label="Median time" value={`${summary.medianSec} s`} />
            <Stat label="Δ accuracy" value={summary.deltaAccuracy === null ? "first attempt" : `${summary.deltaAccuracy >= 0 ? "+" : ""}${Math.round(summary.deltaAccuracy * 100)} pts`} />
            <Stat label="Δ median" value={summary.deltaMedianSec === null ? "first attempt" : `${summary.deltaMedianSec >= 0 ? "+" : ""}${summary.deltaMedianSec} s`} />
          </div>
          <p className="text-sm text-slate-300">Error tags this attempt: {summary.errorTags.join(", ") || "none"}.</p>
          <p className="text-sm text-slate-300">Resolved since last attempt: {summary.resolvedErrorTags.join(", ") || "none"}.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => download(`capstone-${summary.id}.json`, JSON.stringify(summary, null, 2), "application/json")}>Export JSON</button>
            <button type="button" className="btn" onClick={() => download(`capstone-${summary.id}.md`, snapshotMarkdown(buildSnapshot(state, [summary], new Date())), "text/markdown")}>Export Markdown</button>
          </div>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[#0b0f17] p-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 font-mono text-lg">{value}</p>
    </div>
  );
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

