"use client";

import { useState } from "react";
import type { DrillSpec, ErrorTag } from "@/core/types";
import { gradeAnswer } from "@/lib/grading";
import { promptText } from "@/lib/prompt";
import { REMEDIATION_CARDS } from "@/plugins/remediationPlugin";
import AnswerEditor from "./AnswerEditor";
import Stepper from "./Stepper";

// Ungraded-for-progress check used inside Learn. Shows the expected answer and a remediation hint on error.
export default function TryIt({ spec, prompt }: { spec: DrillSpec; prompt?: string }) {
  const [value, setValue] = useState("");
  const [result, setResult] = useState<ReturnType<typeof gradeAnswer> | null>(null);
  const [showSteps, setShowSteps] = useState(false);

  const check = () => {
    if (!value.trim()) return;
    setResult(gradeAnswer(spec, value));
  };
  const tag: ErrorTag | null = result?.errorTag ?? null;

  return (
    <div className="space-y-3 rounded-xl border border-sky-400/20 bg-[#0f1624] p-4">
      <p className="text-xs uppercase tracking-wide text-sky-300">Try it</p>
      <p className="font-mono text-sm text-slate-200">{prompt ?? promptText(spec)}</p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full min-w-0 sm:w-auto">
          <AnswerEditor spec={spec} value={value} onChange={(v) => { setValue(v); setResult(null); }} onEnter={check} />
        </div>
        <button type="button" className="btn btn-primary" onClick={check} disabled={!value.trim()}>Check</button>
        <button type="button" className="btn" onClick={() => setShowSteps((s) => !s)}>{showSteps ? "Hide steps" : "Show steps"}</button>
      </div>
      {result && (
        <div role="status" className={`rounded-lg p-3 text-sm ${result.correct ? "bg-emerald-500/10 text-emerald-200" : "bg-red-500/10 text-red-200"}`}>
          {result.correct ? "✓ Correct." : `✗ Not quite. Expected ${result.expected}.`}
          {tag && REMEDIATION_CARDS[tag] && (
            <p className="mt-2 text-amber-200">
              <strong>{REMEDIATION_CARDS[tag].title}.</strong> {REMEDIATION_CARDS[tag].hint}
            </p>
          )}
        </div>
      )}
      {showSteps && <Stepper spec={spec} />}
    </div>
  );
}
