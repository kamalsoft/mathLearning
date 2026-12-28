"use client";

import { useRef, useState } from "react";
import type { DrillSpec, Grade, RemediationCard } from "@/core/types";
import { needsMod9Panel, mod9PanelLines, promptText } from "@/lib/prompt";
import { DIAGRAMS } from "@/lib/diagrams";
import { ERROR_GUIDE } from "@/content/learn";
import AnswerEditor from "./AnswerEditor";
import MermaidDiagram from "./MermaidDiagram";
import Stepper from "./Stepper";
import ColumnEntry from "./practice/ColumnEntry";
import MistakeDiagnosis from "./practice/MistakeDiagnosis";

export interface DrillOutcome { grade: Grade; remediation: RemediationCard | null }
export interface DrillAnswer { submitted: string; latencyMs: number; hintsUsed: number; mod9Confirmed: boolean }

interface Props {
  spec: DrillSpec;
  mod9Required: boolean;       // stage ≥ 2 or week ≥ 3
  allowHints: boolean;
  onAnswer: (a: DrillAnswer) => DrillOutcome | null;
  onNext?: () => void;
  nextLabel?: string;
}

// One graded item. Hints reveal the walkthrough and are counted. From Stage 2, the mod-9 panel must be ticked.
// mul1 items also offer column-entry mode and a mistake diagnosis after a wrong answer (learning aid only).
export default function DrillRunner({ spec, mod9Required, allowHints, onAnswer, onNext, nextLabel = "Next →" }: Props) {
  const [value, setValue] = useState("");
  const [hints, setHints] = useState(0);
  const [showSteps, setShowSteps] = useState(false);
  const [mod9Ticked, setMod9Ticked] = useState(false);
  const [outcome, setOutcome] = useState<DrillOutcome | null>(null);
  const [mode, setMode] = useState<"whole" | "column">("whole");
  const [columnsDone, setColumnsDone] = useState(false);
  const [submittedValue, setSubmittedValue] = useState("");
  const [diagnosed, setDiagnosed] = useState(false);
  const startedAt = useRef(Date.now());

  const isMul1 = spec.kind === "mul1";
  const needMod9 = mod9Required && needsMod9Panel(spec);
  const remediationTag = outcome?.remediation?.errorTag;
  const remediationDiagram = remediationTag ? ERROR_GUIDE.find((g) => g.tag === remediationTag)?.diagram : undefined;
  const canSubmit = value.trim().length > 0 && (!needMod9 || mod9Ticked) && !outcome;
  // A wrong mul1 answer shows the diagnosis first; the expected answer is revealed after it.
  const diagnosing = !!outcome && !outcome.grade.correct && isMul1 && !diagnosed;
  const revealed = !!outcome && !diagnosing;

  const submit = (raw: string = value) => {
    if (outcome || raw.trim() === "" || (needMod9 && !mod9Ticked)) return;
    setSubmittedValue(raw);
    const result = onAnswer({ submitted: raw, latencyMs: Date.now() - startedAt.current, hintsUsed: hints, mod9Confirmed: mod9Ticked });
    if (result) setOutcome(result);
  };

  // Column mode fills the same value and goes through the same submit path.
  const onColumnsDone = (assembled: string) => {
    setValue(assembled);
    setColumnsDone(true);
    submit(assembled);
  };

  const toggleSteps = () => {
    if (!showSteps && !outcome) setHints((h) => h + 1);
    setShowSteps((s) => !s);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-[#0f1624] p-5">
        <p className="text-xs uppercase tracking-wide text-slate-400">Question</p>
        <p className="mt-1 font-mono text-2xl text-slate-100">{promptText(spec)}</p>
      </div>

      {needMod9 && !outcome && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/5 p-4 text-sm text-amber-100">
          <p className="font-semibold">Mod-9 check (required at this stage)</p>
          <ul className="mt-1 space-y-0.5 font-mono text-xs text-amber-200/80">
            {mod9PanelLines(spec).map((l) => <li key={l}>{l}</li>)}
          </ul>
          <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" checked={mod9Ticked} onChange={(e) => setMod9Ticked(e.target.checked)} />
            I checked the answer against these residues
          </label>
        </div>
      )}

      {isMul1 && !outcome && (
        <div role="radiogroup" aria-label="Answer mode" className="flex flex-wrap gap-2">
          {([["whole", "Whole number"], ["column", "Answer by column"]] as const).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              className={`btn min-h-10 ${mode === m ? "btn-primary" : ""}`}
              onClick={() => setMode(m)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {isMul1 && mode === "column" && !outcome && spec.kind === "mul1" ? (
          <ColumnEntry spec={spec} disabled={columnsDone} onComplete={onColumnsDone} />
        ) : (
          <AnswerEditor spec={spec} value={value} onChange={setValue} disabled={!!outcome} onEnter={() => submit()} />
        )}
        {!outcome && <button type="button" className="btn btn-primary min-h-10" onClick={() => submit()} disabled={!canSubmit}>Submit</button>}
        {(allowHints || outcome) && (
          <button type="button" className="btn min-h-10" onClick={toggleSteps}>
            {outcome ? (showSteps ? "Hide walkthrough" : "Show walkthrough") : (showSteps ? "Hide hint" : `Hint (${hints} used)`)}
          </button>
        )}
      </div>

      {diagnosing && spec.kind === "mul1" && (
        <MistakeDiagnosis spec={spec} submitted={submittedValue} onDone={() => setDiagnosed(true)} />
      )}

      {revealed && outcome && (
        <div role="status" className={`space-y-2 rounded-xl p-4 ${outcome.grade.correct ? "bg-emerald-500/10 text-emerald-100" : "bg-red-500/10 text-red-100"}`}>
          <p className="text-lg font-semibold">{outcome.grade.correct ? "✓ Correct" : `✗ Expected ${outcome.grade.expected}`}</p>
          {outcome.remediation && (
            <p className="text-sm text-amber-200"><strong>{outcome.remediation.title}.</strong> {outcome.remediation.hint}</p>
          )}
          {onNext && <button type="button" className="btn btn-primary min-h-10" onClick={onNext}>{nextLabel}</button>}
        </div>
      )}
      {revealed && outcome && !outcome.grade.correct && remediationDiagram && (
        <MermaidDiagram chart={DIAGRAMS[remediationDiagram]} caption={`Micro-diagram: ${outcome.remediation?.title}`} />
      )}

      {showSteps && <Stepper spec={spec} />}
    </div>
  );
}
