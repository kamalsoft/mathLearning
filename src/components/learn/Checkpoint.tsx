"use client";

import { useState } from "react";
import type { SkillId } from "@/lib/skills";
import { mulberry32 } from "@/lib/drillGen";
import { createStudioKernel, generateValidated } from "@/core/studio";

const kernel = createStudioKernel();
import type { DrillSpec } from "@/core/types";
import TryIt from "../TryIt";

// Three fresh items for the skills in this section. Not graded into progress.
export default function Checkpoint({ skills, title }: { skills: SkillId[]; title: string }) {
  const [items, setItems] = useState<{ id: number; spec: DrillSpec }[] | null>(null);
  const start = () => {
    const rng = mulberry32(Date.now() & 0xffffffff);
    setItems(Array.from({ length: 3 }, (_, i) => ({ id: Date.now() + i, spec: generateValidated(skills[i % skills.length], rng, kernel) })));
  };
  return (
    <section className="space-y-3 rounded-xl border border-white/10 bg-[#0f1624] p-4" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold text-slate-100">{title}</h3>
        <button type="button" className="btn" onClick={start}>{items ? "New set of 3" : "Start 3 checks"}</button>
      </div>
      <p className="text-xs text-slate-400">These checks do not change your progress. Practice tab items do.</p>
      {items?.map((it) => <TryIt key={it.id} spec={it.spec} />)}
    </section>
  );
}
