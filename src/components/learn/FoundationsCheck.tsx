"use client";

import { useState } from "react";
import type { DrillSpec } from "@/core/types";
import AnswerEditor from "../AnswerEditor";
import { gradeAnswer } from "@/lib/grading";
import { mulberry32 } from "@/lib/drillGen";
import { generateValidated, createStudioKernel } from "@/core/studio";
import { FOUNDATIONS_ITEMS, FOUNDATIONS_PASS, FOUNDATIONS_SKILLS } from "@/lib/sections";

const kernel = createStudioKernel();
type Item = { id: number; spec: DrillSpec };
type Result = { correct: number; passed: boolean; saved: boolean } | { error: string };

// Graded Foundations check: 10 items, pass mark 80%, retries allowed. The server records the result (POST /api/state/foundations).
export default function FoundationsCheck() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [values, setValues] = useState<string[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  const start = () => {
    const rng = mulberry32(Date.now() & 0xffffffff);
    setItems(Array.from({ length: FOUNDATIONS_ITEMS }, (_, i) => ({ id: Date.now() + i, spec: generateValidated(FOUNDATIONS_SKILLS[i % FOUNDATIONS_SKILLS.length], rng, kernel) })));
    setValues(Array(FOUNDATIONS_ITEMS).fill(""));
    setResult(null);
  };

  const submit = async () => {
    if (!items) return;
    const correct = items.filter((it, i) => gradeAnswer(it.spec, values[i]).correct).length;
    setBusy(true);
    try {
      const res = await fetch("/api/state/foundations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ correct, total: FOUNDATIONS_ITEMS }) });
      const body = (await res.json()) as { passed?: boolean; saved?: boolean; error?: string };
      setResult(res.ok ? { correct, passed: body.passed === true, saved: body.saved !== false } : { error: body.error ?? "Could not save the check" });
      if (res.ok && body.passed) window.dispatchEvent(new CustomEvent("studio:reload-state"));
    } catch {
      setResult({ error: "Could not reach the server. Your answers are still here, so try again." });
    } finally {
      setBusy(false);
    }
  };

  const allAnswered = items !== null && values.every((v) => v.trim() !== "");
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-300">
        Ten items from the foundations lessons. Pass mark {Math.round(FOUNDATIONS_PASS * 100)}% ({Math.ceil(FOUNDATIONS_PASS * FOUNDATIONS_ITEMS)} of {FOUNDATIONS_ITEMS}). You can retry as often as you like.
      </p>
      {!items && <button type="button" className="btn btn-primary min-h-10" onClick={start}>Start the Foundations check</button>}
      {items && (
        <ol className="space-y-3">
          {items.map((it, i) => (
            <li key={it.id} className="rounded-lg border border-white/10 bg-[#0f1624] p-3">
              <p className="mb-2 text-xs uppercase tracking-wide text-slate-400">Item {i + 1} of {FOUNDATIONS_ITEMS}</p>
              <AnswerEditor spec={it.spec} value={values[i]} disabled={result !== null && "correct" in result && result.passed}
                onChange={(v) => setValues((prev) => prev.map((x, j) => (j === i ? v : x)))} />
            </li>
          ))}
        </ol>
      )}
      {items && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary min-h-10" disabled={!allAnswered || busy} onClick={() => void submit()}>
            {busy ? "Saving…" : "Submit the check"}
          </button>
          <button type="button" className="btn min-h-10" onClick={start}>New set of 10</button>
        </div>
      )}
      {result && "error" in result && <p role="alert" className="text-sm text-amber-200">{result.error}</p>}
      {result && "correct" in result && (
        <p role="status" className={`text-sm font-medium ${result.passed ? "text-emerald-300" : "text-amber-200"}`}>
          {result.passed
            ? `Passed: ${result.correct} of ${FOUNDATIONS_ITEMS}. The next section is open.`
            : `Not yet: ${result.correct} of ${FOUNDATIONS_ITEMS}. You need ${Math.ceil(FOUNDATIONS_PASS * FOUNDATIONS_ITEMS)}. Read the lessons above, then try a new set.`}
          {!result.saved && " (Demo: the result is not saved.)"}
        </p>
      )}
    </div>
  );
}
