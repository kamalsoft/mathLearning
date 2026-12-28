"use client";

import { useState } from "react";
import type { DrillSpec } from "@/core/types";
import { diagnoseMul1, placeName } from "@/lib/diagnosis";

type Mul1Spec = Extract<DrillSpec, { kind: "mul1" }>;
interface Props { spec: Mul1Spec; submitted: string; onDone: () => void }

// Shown after a wrong mul1 answer, before the expected answer. Learning aid only; nothing is recorded.
export default function MistakeDiagnosis({ spec, submitted, onDone }: Props) {
  const diag = diagnoseMul1(spec, submitted);
  const [pick, setPick] = useState<number | null>(null);

  if (pick === null) {
    return (
      <div className="space-y-3 rounded-xl border border-white/10 bg-[#0f1624] p-4">
        <p className="font-semibold text-slate-100">Where did it go wrong?</p>
        <p className="text-sm text-slate-400">Pick the first column you think was wrong (right to left).</p>
        <div className="flex flex-wrap gap-2">
          {diag.columns.map((_, i) => (
            <button key={i} type="button" className="btn min-h-10" onClick={() => setPick(i)}>{placeName(i)}</button>
          ))}
        </div>
      </div>
    );
  }

  const fw = diag.firstWrong;
  let body: string;
  if (fw === null) {
    body = "Your entry is not a plain whole number, so no column can be compared.";
  } else if (fw >= diag.columns.length) {
    body = `Your answer has more digits than the product. The first extra digit is in the ${placeName(fw)} place.`;
  } else {
    const c = diag.columns[fw];
    const verdict = pick === fw ? "Your pick matched the first wrong column." : `Your pick (${placeName(pick)}) did not match the first wrong column.`;
    body = `Correct column: ${placeName(fw)}. Formula: ${c.formula}. Expected digit ${c.digitOut}; you wrote ${submitted.replace(/\D/g, "").split("").reverse()[fw] ?? "0"}. ${verdict}`;
  }

  return (
    <div className="space-y-3 rounded-xl border border-white/10 bg-[#0f1624] p-4">
      <p className="font-semibold text-slate-100">Diagnosis</p>
      <p className="text-sm text-slate-100">{body}</p>
      <button type="button" className="btn btn-primary min-h-10" onClick={onDone}>Show expected answer</button>
    </div>
  );
}
