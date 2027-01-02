"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { LEARN_MODULES as ALL_MODULES, type Block, type LearnModule, type LearnSection } from "@/content/learn";
import { DIAGRAMS } from "@/lib/diagrams";
import { courseOutlineRows } from "@/lib/courseOutline";
import { LEARN_ORDER, completedLine, gateTargetText, lessonLine, learnChain, lessonSequence, sortByLearnOrder, type ModuleStatus } from "@/lib/learnOrder";
import type { RulesConfig } from "@/lib/rules";
import MermaidDiagram from "../MermaidDiagram";
import Stepper from "../Stepper";
import TryIt from "../TryIt";
import Checkpoint from "./Checkpoint";
import CourseOutline from "./CourseOutline";
import ExampleText from "./ExampleText";
import FoundationsCheck from "./FoundationsCheck";
import { sectionsDoneText } from "./levelStripModel";
import Walkthrough from "./Walkthrough";

// Learn portion: modules → lessons (h2 module, h3 lesson, h4 practice). Lessons are always readable; only practice and graded checks lock.
// Locked modules are not listed: the sequence stops before the first locked module, and a line says when the next stage opens.
// modules: the list a demo visitor may see (the admin ticks them); default is every module. Shown in learn order.
// statuses: per-module status from moduleStatuses(); the sequence and gate come from it (learnChain), so the gate rule is unchanged.
// rules: admin level rules, used only to show the accuracy target in words (defaults when undefined).
export default function LearnHub({ startModuleId, modules = ALL_MODULES, statuses = [], rules }: { startModuleId?: string; modules?: LearnModule[]; statuses?: ModuleStatus[]; rules?: RulesConfig } = {}) {
  const LEARN_MODULES = sortByLearnOrder(modules);
  // The start module is read on mount only, so progress updates never move the reader's place.
  const [mi, setMi] = useState(() => Math.max(0, LEARN_MODULES.findIndex((m) => m.id === startModuleId)));
  const [si, setSi] = useState(0);
  const mod = LEARN_MODULES[mi];
  const section: LearnSection | undefined = mod?.sections[si];
  // Only the visible modules (Demo ticks) feed the chain, the sequence, the counts and the outline, so unticked modules never appear.
  const visibleIds = LEARN_MODULES.map((m) => m.id);
  const chain = learnChain(statuses, visibleIds);
  const flat = lessonSequence(chain.ids, LEARN_MODULES);
  const pos = flat.findIndex(([id, s_]) => id === mod?.id && s_ === si);
  const endOfOpen = pos >= 0 && pos === flat.length - 1 && chain.nextLocked;
  // The first locked module is the one the reader is blocked by at the end of the open content.
  const nextLocked = endOfOpen ? statuses.find((s) => s.status === "locked") : undefined;
  const gate = nextLocked ? gateTargetText(rules, nextLocked.id) : null;

  const numberOf = (id: string) => LEARN_ORDER.indexOf(id) + 1;
  const modStatus = statuses.find((x) => x.id === mod?.id);
  const practiceLocked = modStatus?.status === "locked";
  const done = completedLine(statuses, visibleIds);
  const doneCount = statuses.filter((s) => s.status === "complete" && visibleIds.includes(s.id)).length;
  const outline = courseOutlineRows({ modules: LEARN_MODULES, statuses, sequence: flat, viewedId: mod?.id ?? "", viewedSection: si });
  const progress = statuses.length > 0 ? sectionsDoneText(doneCount, LEARN_MODULES.length) : null;

  // After a module or lesson change, move focus to the lesson heading so keyboard focus is not lost
  // (the mobile list closes). Skipped on mount so the page does not jump on load.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const lastPlace = useRef<string | null>(null);
  useEffect(() => {
    const place = `${mi}-${si}`;
    if (lastPlace.current === null) { lastPlace.current = place; return; }
    if (lastPlace.current === place) return;
    lastPlace.current = place;
    headingRef.current?.focus({ preventScroll: true });
  }, [mi, si]);

  // Every hook is above this line. A visitor with no open lessons has no module to show.
  if (!mod || !section) return <p className="text-slate-400">No lessons are open for this account yet.</p>;

  const go = (m_: number, s_: number) => {
    setMi(m_); setSi(s_);
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div className="grid min-w-0 gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
      <div className="min-w-0 lg:sticky lg:top-4 lg:self-start">
        {done && <p className="mb-3 text-xs text-slate-400">{done}</p>}
        <CourseOutline rows={outline} currentTitle={section.title} onOpen={(id, s_) => go(LEARN_MODULES.findIndex((m) => m.id === id), s_)} />
      </div>

      <article className="min-w-0 max-w-[68ch] space-y-6 sm:space-y-8">
        <header className="card space-y-3 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">{`Module ${numberOf(mod.id)} of ${LEARN_ORDER.length}`}</p>
            <button type="button" className="btn min-h-10" onClick={() => openTab("report")}>See your stage map</button>
          </div>
          <h2 className="text-xl font-semibold text-slate-50">{mod.title}</h2>
          <p className="text-base text-slate-300">{mod.blurb}</p>
          <div className="flex flex-wrap gap-2 text-xs text-slate-300">
            <span className="rounded-full border border-white/15 px-2.5 py-0.5">{`Lesson ${si + 1} of ${mod.sections.length}`}</span>
            {progress && <span className="rounded-full border border-white/15 px-2.5 py-0.5">{progress}</span>}
          </div>
          {lessonLine(modStatus) && <p className="text-sm text-slate-300">{lessonLine(modStatus)}</p>}
        </header>

        <section className="space-y-6" aria-label={section.title}>
          <h3 ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-slate-50">{section.title}</h3>
          {/* Keyed by lesson so checkpoints, try-it and steppers reset when the learner moves on. */}
          {section.blocks.map((b, k) => <BlockView key={`${section.id}-${k}`} block={b} locked={practiceLocked} reason={modStatus?.reason ?? null} />)}
        </section>

        <nav className="sticky bottom-0 z-10 card space-y-2 p-3 sm:space-y-3 sm:p-4" aria-label="Section navigation">
          {pos >= 0 && <p className="sr-only text-center text-xs text-slate-400 sm:not-sr-only">{`Lesson ${pos + 1} of ${flat.length} open lessons`}</p>}
          <div className="flex gap-2 sm:flex-row sm:items-stretch sm:gap-3">
            <button type="button" className="btn min-h-10 flex-1 sm:flex-1" disabled={pos <= 0}
              onClick={() => { const [id, s_] = flat[pos - 1]; go(LEARN_MODULES.findIndex((m) => m.id === id), s_); }}><span aria-hidden="true">← </span>Previous lesson</button>
            {endOfOpen
              ? <div className="flex flex-col gap-2 text-sm text-slate-300 sm:flex-1 sm:items-end sm:text-right">
                  <p>{`${nextLocked?.reason ?? "The next stage is locked until this one is complete"}.`}</p>
                  {gate && <p className="text-xs text-slate-400">{gate}</p>}
                  <button type="button" className="btn btn-primary min-h-10" onClick={() => openTab("practice")}>Go to Practice</button>
                </div>
              : <button type="button" className="btn btn-primary min-h-10 sm:flex-1" disabled={pos < 0 || pos >= flat.length - 1}
                  onClick={() => { const [id, s_] = flat[pos + 1]; go(LEARN_MODULES.findIndex((m) => m.id === id), s_); }}>Next lesson <span aria-hidden="true">→</span></button>}
          </div>
        </nav>
      </article>
    </div>
  );
}

// Moves to another portion tab (Practice, Report) using the Shell's studio:navigate event.
function openTab(tab: "practice" | "report") {
  window.dispatchEvent(new CustomEvent("studio:navigate", { detail: tab }));
}

// Practice blocks (try, checkpoint, graded check) share one card with a "Practice" header. Locked, the card shows the same reason as the lesson line.
function Practice({ locked, reason, children }: { locked: boolean; reason: string | null; children: ReactNode }) {
  return (
    <div className={`space-y-3 rounded-xl border p-4 ${locked ? "border-dashed border-white/15" : "border-sky-400/25 bg-[#131a26]"}`}>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-sky-200">Practice{locked ? " · locked" : ""}</h4>
      {locked ? <p className="text-sm text-slate-400">{reason ? `Practice locked. ${reason}.` : "Practice locked."}</p> : children}
    </div>
  );
}

const CALLOUT_LABEL = { tip: "Tip", note: "Note", warn: "Watch out" } as const;

function BlockView({ block, locked, reason }: { block: Block; locked: boolean; reason: string | null }) {
  switch (block.type) {
    case "p": return <p className="leading-relaxed text-slate-300">{block.text}</p>;
    case "callout": return (
      <div className="rounded-lg border-l-2 border-sky-300/60 bg-white/5 px-4 py-3 text-sm leading-relaxed text-slate-200">
        <span className="font-semibold text-slate-50">{CALLOUT_LABEL[block.tone]}: </span>{block.text}
      </div>
    );
    case "formula": return (
      <pre tabIndex={0} role="region" aria-label="Formula" className="overflow-x-auto rounded-xl bg-[#0b0f17] p-4 font-mono text-sm text-sky-200 ring-1 ring-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus)">{block.lines.join("\n")}</pre>
    );
    case "list": return (
      <ul className="list-disc space-y-2 pl-6 text-slate-300">{block.items.map((t) => <li key={t}>{t}</li>)}</ul>
    );
    case "mermaid": return <MermaidDiagram chart={DIAGRAMS[block.chart]} caption={block.caption} />;
    case "stepper": return <Stepper spec={block.spec} caption={block.caption} />;
    case "try": return <Practice locked={locked} reason={reason}><TryIt spec={block.spec} prompt={block.prompt} /></Practice>;
    case "checkpoint": return <Practice locked={locked} reason={reason}><Checkpoint skills={block.skills} title={block.title} /></Practice>;
    case "example": return <ExampleText skill={block.skill} digits={block.digits} template={block.template} />;
    case "walkthrough": return <Walkthrough skill={block.skill} digits={block.digits} caption={block.caption} />;
    case "foundations-check": return <Practice locked={locked} reason={reason}><FoundationsCheck /></Practice>;
  }
}
