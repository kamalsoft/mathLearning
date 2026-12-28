"use client";

import { useState } from "react";
import type { ErrorTag, DrillSpec } from "@/core/types";
import { useStudio } from "../StudioProvider";
import DrillRunner from "../DrillRunner";
import MermaidDiagram from "../MermaidDiagram";
import { ERROR_GUIDE } from "@/content/learn";
import { DIAGRAMS } from "@/lib/diagrams";
import { TAG_SKILLS } from "@/lib/errorSkills";
import { SKILL_STAGE, SKILL_LABEL } from "@/lib/skills";
import { mulberry32 } from "@/lib/drillGen";
import { generateValidated } from "@/core/studio";
import { weekOf } from "@/lib/state";
import { REMEDIATION_CARDS } from "@/plugins/remediationPlugin";

// Hotspot replay: the tag's micro-diagram plus a 3-item targeted quiz that updates progress.
export default function ErrorModal({ tag, onClose }: { tag: ErrorTag; onClose: () => void }) {
  const { state, answer, kernel } = useStudio();
  const [items, setItems] = useState<{ id: number; skill: string; spec: DrillSpec }[] | null>(null);
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const guide = ERROR_GUIDE.find((g) => g.tag === tag)!;
  const card = REMEDIATION_CARDS[tag];
  const skills = state ? TAG_SKILLS[tag].filter((s) => state.unlocked.includes(s)) : [];
  const week = state ? weekOf(state, new Date()) : 1;

  const start = () => {
    const rng = mulberry32(Date.now() & 0xffffffff);
    setItems(Array.from({ length: 3 }, (_, i) => {
      const skill = skills[i % skills.length];
      return { id: Date.now() + i, skill, spec: generateValidated(skill, rng, kernel) };
    }));
    setIndex(0);
    setCorrect(0);
  };

  const done = items !== null && index >= items.length;
  const current = items && !done ? items[index] : null;

  return (
    <div role="dialog" aria-modal="true" aria-label={`Hotspot: ${tag}`} className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4">
      <div className="my-8 w-full max-w-3xl space-y-5 rounded-2xl bg-[#0f1624] p-6 ring-1 ring-white/10">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-slate-400">{tag}</p>
            <h3 className="text-xl font-semibold">{card?.title}</h3>
          </div>
          <button type="button" className="btn" onClick={onClose}>Close</button>
        </div>
        <p className="text-sm text-slate-300">{guide.meaning} <span className="text-amber-200">Fix: {guide.fix}</span></p>
        <MermaidDiagram chart={DIAGRAMS[guide.diagram]} caption="Micro-diagram for this error" />

        <section className="space-y-3" aria-label="Targeted quiz">
          <h4 className="font-semibold">Targeted quiz (3 items)</h4>
          {skills.length === 0 && <p className="text-sm text-slate-400">No unlocked skill matches this tag yet. Unlock more skills in Practice.</p>}
          {skills.length > 0 && !items && <button type="button" className="btn btn-primary" onClick={start}>Start targeted quiz</button>}
          {done && <p className="text-lg text-emerald-200">Finished: {correct} of 3 correct.</p>}
          {current && (
            <>
              <p className="text-xs text-slate-400">Item {index + 1} of 3 · {SKILL_LABEL[current.skill as keyof typeof SKILL_LABEL]} · Stage {SKILL_STAGE[current.skill as keyof typeof SKILL_STAGE]}</p>
              <DrillRunner
                key={current.id}
                spec={current.spec}
                mod9Required={SKILL_STAGE[current.skill as keyof typeof SKILL_STAGE] >= 2 || week >= 3}
                allowHints
                onAnswer={(a) => {
                  const r = answer({ spec: current.spec, submitted: a.submitted, hintsUsed: a.hintsUsed, latencyMs: a.latencyMs, mod9Confirmed: a.mod9Confirmed });
                  if (!r) return null;
                  if (r.grade.correct) setCorrect((c) => c + 1);
                  return { grade: r.grade, remediation: r.remediation };
                }}
                onNext={() => setIndex((i) => i + 1)}
                nextLabel={index === 2 ? "Finish" : "Next item →"}
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
