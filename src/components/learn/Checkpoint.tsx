"use client";

import { useState } from "react";
import type { SkillId } from "@/lib/skills";
import { mulberry32 } from "@/lib/drillGen";
import { createStudioKernel, generateValidated } from "@/core/studio";

const kernel = createStudioKernel();
import type { DrillSpec } from "@/core/types";
import TryIt from "../TryIt";

// Try 3: three fresh items for the skills in this section. Ungraded, and not saved to progress.
// Shown inside a Practice card (LearnHub), so the title is a label, not a heading.
export default function Checkpoint({ skills, title }: { skills: SkillId[]; title: string }) {
  const [items, setItems] = useState<{ id: number; spec: DrillSpec }[] | null>(null);
  const start = () => {
    const rng = mulberry32(Date.now() & 0xffffffff);
    setItems(Array.from({ length: 3 }, (_, i) => ({ id: Date.now() + i, spec: generateValidated(skills[i % skills.length], rng, kernel) })));
  };
  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold text-slate-100">{title}</p>
        <button type="button" className="btn min-h-10" onClick={start}>{items ? "New Try 3 set" : "Start Try 3"}</button>
      </div>
      <p className="text-sm text-slate-400">Three new questions. They do not change your progress. Questions on the Practice tab do.</p>
      {items?.map((it) => <TryIt key={it.id} spec={it.spec} />)}
    </section>
  );
}
