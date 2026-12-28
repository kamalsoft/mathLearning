"use client";

import { answerMode } from "@/lib/prompt";
import type { DrillSpec } from "@/core/types";

// Answer input by mode: "verdict" (pass/fail buttons), "pair" (quotient + remainder), "number".
export default function AnswerEditor({
  spec, value, onChange, disabled, onEnter,
}: { spec: DrillSpec; value: string; onChange: (v: string) => void; disabled?: boolean; onEnter?: () => void }) {
  const mode = answerMode(spec);
  if (mode === "verdict") {
    return (
      <div className="flex gap-2" role="radiogroup" aria-label="Verdict">
        {["pass", "fail"].map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            disabled={disabled}
            onClick={() => onChange(v)}
            className={`btn ${value === v ? "btn-primary" : ""}`}
          >
            {v === "pass" ? "Pass" : "Fail"}
          </button>
        ))}
      </div>
    );
  }
  if (mode === "pair") {
    const m = value.match(/^(\d*)(?:\s+r\s*(\d*))?$/);
    const q = m?.[1] ?? "";
    const r = m?.[2] ?? "";
    return (
      <div className="flex flex-wrap items-center gap-2 font-mono text-sm">
        <label className="flex items-center gap-1">Quotient
          <input className="field w-32" inputMode="numeric" disabled={disabled} value={q}
            onChange={(e) => onChange(`${e.target.value.replace(/\D/g, "")} r ${r}`)}
            onKeyDown={(e) => e.key === "Enter" && onEnter?.()} aria-label="Quotient" />
        </label>
        <label className="flex items-center gap-1">Remainder
          <input className="field w-24" inputMode="numeric" disabled={disabled} value={r}
            onChange={(e) => onChange(`${q} r ${e.target.value.replace(/\D/g, "")}`)}
            onKeyDown={(e) => e.key === "Enter" && onEnter?.()} aria-label="Remainder" />
        </label>
      </div>
    );
  }
  return (
    <input className="field w-full sm:w-48" inputMode="numeric" disabled={disabled} value={value}
      placeholder="your answer" aria-label="Your answer"
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && onEnter?.()} />
  );
}
