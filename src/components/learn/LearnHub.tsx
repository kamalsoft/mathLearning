"use client";

import { useState } from "react";
import { LEARN_MODULES as ALL_MODULES, type Block, type LearnModule, type LearnSection } from "@/content/learn";
import { DIAGRAMS } from "@/lib/diagrams";
import MermaidDiagram from "../MermaidDiagram";
import Stepper from "../Stepper";
import TryIt from "../TryIt";
import Checkpoint from "./Checkpoint";
import ExampleText from "./ExampleText";
import Walkthrough from "./Walkthrough";

// Learn portion: modules → sections. Each section is prose plus interactive blocks.
// modules: the list a demo visitor may see (the admin ticks them); default is every module.
export default function LearnHub({ startModuleId, modules = ALL_MODULES }: { startModuleId?: string; modules?: LearnModule[] } = {}) {
  const LEARN_MODULES = modules;
  const [mi, setMi] = useState(() => Math.max(0, LEARN_MODULES.findIndex((m) => m.id === startModuleId)));
  const [si, setSi] = useState(0);
  const mod = LEARN_MODULES[mi];
  const section: LearnSection = mod.sections[si];
  const flat = LEARN_MODULES.flatMap((m, m_) => m.sections.map((_, s_) => [m_, s_] as const));
  const pos = flat.findIndex(([a, b]) => a === mi && b === si);

  const [navOpen, setNavOpen] = useState(false); // mobile disclosure only; md+ always shows the list

  const go = (m_: number, s_: number) => { setMi(m_); setSi(s_); setNavOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[260px_1fr]">
      <nav aria-label="Learn modules" className="min-w-0 space-y-3">
        <button type="button" className="btn flex w-full items-center justify-between gap-2 md:hidden" aria-expanded={navOpen} aria-controls="learn-module-list"
          onClick={() => setNavOpen((o) => !o)}>
          <span className="truncate">Current: {section.title}</span>
          <span className="shrink-0 text-sky-300">· Change</span>
        </button>
        <div id="learn-module-list" className={`${navOpen ? "block" : "hidden"} space-y-3 md:block`}>
          {LEARN_MODULES.map((m, m_) => (
            <div key={m.id} className={`rounded-xl p-3 ring-1 ${m_ === mi ? "bg-sky-500/10 ring-sky-400/30" : "bg-[#131a26] ring-white/10"}`}>
              <button type="button" className="min-h-10 w-full text-left text-sm font-semibold text-slate-100 md:min-h-0" onClick={() => go(m_, 0)} aria-current={m_ === mi ? "true" : undefined}>
                {m.title}
              </button>
              {m_ === mi && (
                <ol className="mt-2 space-y-1">
                  {m.sections.map((s, s_) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => go(m_, s_)} aria-current={s_ === si ? "step" : undefined}
                        className={`min-h-10 w-full rounded-md px-2 py-1 text-left text-xs md:min-h-0 ${s_ === si ? "bg-white/10 text-sky-200" : "text-slate-400 hover:text-slate-200"}`}>
                        {s_ + 1}. {s.title}
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ))}
        </div>
      </nav>

      <article className="min-w-0 space-y-6">
        <header>
          <p className="text-xs uppercase tracking-wide text-slate-400">{mod.title}</p>
          <h2 className="mt-1 text-2xl font-semibold">{section.title}</h2>
          <p className="mt-1 text-sm text-slate-400">{mod.blurb}</p>
        </header>

        {/* Keyed by section so checkpoints, try-it and steppers reset when the learner moves on. */}
        {section.blocks.map((b, k) => <BlockView key={`${section.id}-${k}`} block={b} />)}

        <nav className="flex items-center justify-between gap-3 border-t border-white/10 pt-4" aria-label="Section navigation">
          <button type="button" className="btn" disabled={pos <= 0}
            onClick={() => { const [m_, s_] = flat[pos - 1]; go(m_, s_); }}>← Previous section</button>
          <span className="text-xs text-slate-400">{pos + 1} of {flat.length}</span>
          <button type="button" className="btn btn-primary" disabled={pos >= flat.length - 1}
            onClick={() => { const [m_, s_] = flat[pos + 1]; go(m_, s_); }}>Next section →</button>
        </nav>
      </article>
    </div>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "p": return <p className="leading-relaxed text-slate-300">{block.text}</p>;
    case "callout": {
      const tone = block.tone === "warn" ? "border-amber-400/40 bg-amber-500/5 text-amber-100" : block.tone === "tip" ? "border-emerald-400/30 bg-emerald-500/5 text-emerald-100" : "border-sky-400/30 bg-sky-500/5 text-sky-100";
      return <div className={`rounded-xl border p-4 text-sm ${tone}`}>{block.text}</div>;
    }
    case "formula": return (
      <pre className="overflow-x-auto rounded-xl bg-[#0b0f17] p-4 font-mono text-sm text-sky-200 ring-1 ring-white/10">{block.lines.join("\n")}</pre>
    );
    case "list": return (
      <ul className="list-disc space-y-2 pl-6 text-slate-300">{block.items.map((t) => <li key={t}>{t}</li>)}</ul>
    );
    case "mermaid": return <MermaidDiagram chart={DIAGRAMS[block.chart]} caption={block.caption} />;
    case "stepper": return <Stepper spec={block.spec} caption={block.caption} />;
    case "try": return <TryIt spec={block.spec} prompt={block.prompt} />;
    case "checkpoint": return <Checkpoint skills={block.skills} title={block.title} />;
    case "example": return <ExampleText skill={block.skill} digits={block.digits} template={block.template} />;
    case "walkthrough": return <Walkthrough skill={block.skill} digits={block.digits} caption={block.caption} />;
  }
}
