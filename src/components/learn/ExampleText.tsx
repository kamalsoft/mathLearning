"use client";

import type { Stage1RuleId } from "@/lib/stage1Rules";
import { useHourlyExample } from "./useHourlyExample";

// Prose with the hour's example numbers filled in: {n} = number, {zn} = zero-prefixed, {answer} = product.
export default function ExampleText({ skill, digits, template }: { skill: Stage1RuleId; digits: number; template: string }) {
  const ex = useHourlyExample(skill, digits);
  if (!ex) return <p className="leading-relaxed text-slate-300">&nbsp;</p>;
  const text = template
    .replaceAll("{zn}", ex.zeroPrefixed)
    .replaceAll("{n}", String(ex.multiplicand))
    .replaceAll("{answer}", String(ex.answer));
  return <p className="leading-relaxed text-slate-300">{text}</p>;
}
