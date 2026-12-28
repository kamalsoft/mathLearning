"use client";

import type { Stage1RuleId } from "@/lib/stage1Rules";
import { useHourlyExample } from "./useHourlyExample";

// Worked example: prose with the hour's example numbers filled in: {n} = number, {zn} = zero-prefixed, {answer} = product.
export default function ExampleText({ skill, digits, template }: { skill: Stage1RuleId; digits: number; template: string }) {
  const ex = useHourlyExample(skill, digits);
  const text = ex
    ? template.replaceAll("{zn}", ex.zeroPrefixed).replaceAll("{n}", String(ex.multiplicand)).replaceAll("{answer}", String(ex.answer))
    : "Loading this hour's example…";
  return (
    <div className="space-y-2 rounded-xl border border-amber-300/30 bg-amber-300/5 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-200">Worked example</p>
      <p className="leading-relaxed text-slate-100">{text}</p>
    </div>
  );
}
