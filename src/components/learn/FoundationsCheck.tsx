"use client";

import { useState } from "react";
import type { DrillSpec } from "@/core/types";
import AnswerEditor from "../AnswerEditor";
import { FOUNDATIONS_ITEMS, FOUNDATIONS_PASS } from "@/lib/sections";

type Item = { id: number; spec: DrillSpec };
type Result = { correct: number; passed: boolean; saved: boolean } | { error: string };

// Graded Foundations check: 10 items from the server, pass mark 80%, retries allowed. The server grades the answers (POST /api/state/foundations).
export default function FoundationsCheck() {
  const [setId, setSetId] = useState<string | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [values, setValues] = useState<string[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/state/foundations");
      const body = (await res.json().catch(() => ({}))) as { setId?: string; items?: Item[]; error?: string };
      if (!res.ok || !body.setId || !body.items) {
        setResult({ error: body.error ?? "Could not start the check" });
        return;
      }
      setSetId(body.setId);
      setItems(body.items);
      setValues(Array(body.items.length).fill(""));
      setResult(null);
    } catch {
      setResult({ error: "Could not reach the server. Try again." });
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!items || !setId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/state/foundations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ setId, answers: values }) });
      const body = (await res.json()) as { correct?: number; passed?: boolean; saved?: boolean; error?: string };
      setResult(res.ok ? { correct: body.correct ?? 0, passed: body.passed === true, saved: body.saved !== false } : { error: body.error ?? "Could not save the check" });
      if (res.ok && body.passed) window.dispatchEvent(new CustomEvent("studio:reload-state"));
    } catch {
      setResult({ error: "Could not reach the server. Your answers are still here, so try again." });
    } finally {
      setBusy(false);
    }
  };

  const allAnswered = items !== null && values.every((v) => v.trim() !== "");
  const graded = result !== null && "correct" in result;
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-300">
        Ten items from the Stage 1 skills. Pass mark {Math.round(FOUNDATIONS_PASS * 100)}% ({Math.ceil(FOUNDATIONS_PASS * FOUNDATIONS_ITEMS)} of {FOUNDATIONS_ITEMS}). You can retry as often as you like.
      </p>
      {!items && <button type="button" className="btn btn-primary min-h-10" disabled={busy} onClick={() => void start()}>{busy ? "Starting…" : "Start the Foundations check"}</button>}
      {items && (
        <ol className="space-y-3">
          {items.map((it, i) => (
            <li key={it.id} className="border-t border-white/10 pt-3 first:border-t-0 first:pt-0">
              <p className="mb-2 text-xs uppercase tracking-wide text-slate-400">Item {i + 1} of {FOUNDATIONS_ITEMS}</p>
              <AnswerEditor spec={it.spec} value={values[i]} disabled={graded}
                onChange={(v) => setValues((prev) => prev.map((x, j) => (j === i ? v : x)))} />
            </li>
          ))}
        </ol>
      )}
      {items && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary min-h-10" disabled={!allAnswered || busy || graded} aria-describedby={allAnswered || graded ? undefined : "check-submit-hint"} onClick={() => void submit()}>
            {busy ? "Saving…" : "Submit the check"}
          </button>
          {!allAnswered && !graded && <p id="check-submit-hint" className="text-sm text-slate-400">{`Answer all ${FOUNDATIONS_ITEMS} items to submit.`}</p>}
          <button type="button" className="btn min-h-10" disabled={busy} onClick={() => void start()}>New set of 10</button>
        </div>
      )}
      {result && "error" in result && <p role="alert" className="text-sm font-medium text-slate-100"><span aria-hidden="true">! </span>{result.error}</p>}
      {result && "correct" in result && (
        <p role="status" className="text-sm font-medium text-slate-100">
          <span aria-hidden="true">{result.passed ? "✓ " : "• "}</span>
          {result.passed
            ? `Passed: ${result.correct} of ${FOUNDATIONS_ITEMS}. The next stage is open.`
            : `Not yet: ${result.correct} of ${FOUNDATIONS_ITEMS}. You need ${Math.ceil(FOUNDATIONS_PASS * FOUNDATIONS_ITEMS)}. Read the lessons above, then try a new set.`}
          {!result.saved && " (Demo: the result is not saved.)"}
        </p>
      )}
    </div>
  );
}
