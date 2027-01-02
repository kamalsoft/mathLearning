"use client";

import Collapsible from "@/components/ui/Collapsible";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { FAQ } from "@/lib/faq";
import { FAQ_CATEGORIES, type FaqFilterCategory } from "@/lib/faqFilter";
import {
  ACCOUNT_NOTES, DEMO_NOTES, GLOSSARY, GUIDES, HELP_SECTIONS, KEYBOARD_NOTES, LOCKED_NOTES, PROGRESS_NOTES,
  START_CARDS, STILL_STUCK, TROUBLESHOOTING, searchHelp, type HelpSection, type HelpSectionId, type NoteItem,
} from "@/lib/helpContent";
import { HelpFaq } from "./HelpFaq";
import { HelpSectionIndex } from "./HelpSectionIndex";

const CARD = "rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10";
const LINK_BTN = "btn inline-flex min-h-10 items-center px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]";
const CHIP = "min-h-10 rounded-full px-4 text-sm ring-1 ring-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] aria-pressed:bg-sky-500/20 aria-pressed:text-sky-100 aria-pressed:ring-sky-400/60";
// While a search is set, only the guides and the questions are shown.
const SEARCHABLE: ReadonlySet<HelpSectionId> = new Set<HelpSectionId>(["guides", "questions"]);

function Section({ section, children }: { section: HelpSection; children: ReactNode }) {
  return (
    <section id={`help-${section.id}`} aria-labelledby={`help-${section.id}-title`} className="scroll-mt-6 space-y-4">
      <div className="space-y-1">
        <h2 id={`help-${section.id}-title`} className="text-xl font-semibold tracking-tight">{section.title}</h2>
        {section.intro && <p className="text-slate-300">{section.intro}</p>}
      </div>
      {children}
    </section>
  );
}

function NoteList({ items }: { items: NoteItem[] }) {
  return (
    <dl className="grid gap-3 md:grid-cols-2">
      {items.map((n) => (
        <div key={n.title} className={CARD}>
          <dt className="font-medium text-slate-100">{n.title}</dt>
          <dd className="mt-1 text-slate-300">{n.text}</dd>
        </div>
      ))}
    </dl>
  );
}

export function HelpCenter() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FaqFilterCategory>("All");
  const { guides, faq } = useMemo(() => searchHelp(query, category), [query, category]);
  const section = (id: string) => HELP_SECTIONS.find((s) => s.id === id)!;
  const searching = query.trim().length > 0;
  const show = (id: HelpSectionId) => !searching || SEARCHABLE.has(id);
  const visibleSections = HELP_SECTIONS.filter((s) => show(s.id));

  return (
    <div className="space-y-6">
      {show("start") && (
        <Section section={section("start")}>
          <div className="grid gap-3 md:grid-cols-3">
            {START_CARDS.map((c) => (
              <article key={c.title} className={`${CARD} flex flex-col gap-3`}>
                <h3 className="font-semibold text-slate-100">{c.title}</h3>
                <p className="text-slate-300">{c.text}</p>
                <Link href={c.href} className={`${LINK_BTN} mt-auto self-start`}>{c.linkText}</Link>
              </article>
            ))}
          </div>
        </Section>
      )}

      <div className="card p-5 space-y-3">
        <div className="space-y-1">
          <label htmlFor="help-search" className="text-sm font-medium text-slate-200">Search guides and questions</label>
          <input
            id="help-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. demo, unlock, save"
            className="field min-h-10 w-full px-3"
          />
        </div>
        <div role="group" aria-label="Filter by topic" className="flex flex-wrap gap-2">
          {(["All", ...FAQ_CATEGORIES] as const).map((c) => (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={CHIP}>
              {c}
            </button>
          ))}
        </div>
        <p aria-live="polite" className="text-sm text-slate-300">
          Showing {guides.length} of {GUIDES.length} guides and {faq.length} of {FAQ.length} questions.
          {searching && " Other sections are hidden while you search."}
        </p>
      </div>

      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-8">
        <HelpSectionIndex sections={visibleSections} />

        <div className="mt-6 min-w-0 space-y-8 lg:mt-0">
          {show("guides") && (
            <Section section={section("guides")}>
              {guides.length === 0 ? (
                <p className={`${CARD} text-slate-300`}>
                  {category !== "All"
                    ? "No guides in this topic. Choose All to see every guide."
                    : "No guides match this search. Try a shorter word, or clear the search."}
                </p>
              ) : (
                guides.map((g) => (
                  <article key={g.id} id={`help-guide-${g.id}`} className="scroll-mt-6">
                    <Collapsible
                      summary={<span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5"><span className="text-lg font-semibold text-slate-100">{g.title}</span><span className="text-xs text-slate-400">Topic: {g.category}</span></span>}
                      count={g.steps.length}>
                      <ol className="list-decimal space-y-2 pl-5 text-slate-300">
                        {g.steps.map((step) => <li key={step}>{step}</li>)}
                      </ol>
                      <p className="text-slate-300">
                        <span className="font-medium text-slate-200">You should see: </span>{g.youSee}
                      </p>
                      <Link href="/" className={`${LINK_BTN} self-start`}>Open the {g.tab} tab</Link>
                    </Collapsible>
                  </article>
                ))
              )}
            </Section>
          )}

          {show("questions") && (
            <Section section={section("questions")}>
              <HelpFaq items={faq} />
            </Section>
          )}

          {show("progress") && (
            <Section section={section("progress")}>
              <Collapsible summary={<span className="text-sm font-medium text-slate-200">Show details</span>}>
              <div className="space-y-3">
                <h3 className="text-lg font-semibold text-slate-100">Sync messages in the header</h3>
                <dl className="grid gap-3 md:grid-cols-2">
                  {PROGRESS_NOTES.map((n) => (
                    <div key={n.message} className={CARD}>
                      <dt className="font-semibold text-slate-100">&ldquo;{n.message}&rdquo;</dt>
                      <dd className="mt-1 text-slate-300"><span className="font-medium text-slate-200">What it means: </span>{n.meaning}</dd>
                      <dd className="mt-1 text-slate-300"><span className="font-medium text-slate-200">What to do: </span>{n.fix}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="space-y-3">
                <h3 className="text-lg font-semibold text-slate-100">Locked</h3>
                <NoteList items={LOCKED_NOTES} />
              </div>
              </Collapsible>
            </Section>
          )}

          {show("demo") && (
            <Section section={section("demo")}>
              <Collapsible summary={<span className="text-sm font-medium text-slate-200">Show details</span>}>
              <NoteList items={DEMO_NOTES} />
              </Collapsible>
            </Section>
          )}

          {show("accounts") && (
            <Section section={section("accounts")}>
              <Collapsible summary={<span className="text-sm font-medium text-slate-200">Show details</span>}>
              <NoteList items={ACCOUNT_NOTES} />
              </Collapsible>
            </Section>
          )}

          {show("troubleshooting") && (
            <Section section={section("troubleshooting")}>
              <Collapsible summary={<span className="text-sm font-medium text-slate-200">Show details</span>}>
              <dl className="grid gap-3 md:grid-cols-2">
                {TROUBLESHOOTING.map((t) => (
                  <div key={t.problem} className={CARD}>
                    <dt className="font-semibold text-slate-100">{t.problem}</dt>
                    <dd className="mt-1 text-slate-300">{t.fix}</dd>
                  </div>
                ))}
              </dl>
              </Collapsible>
            </Section>
          )}

          {show("glossary") && (
            <Section section={section("glossary")}>
              <Collapsible summary={<span className="text-sm font-medium text-slate-200">Show details</span>}>
              <dl className="grid gap-3 md:grid-cols-2">
                {GLOSSARY.map((g) => (
                  <div key={g.term} className={CARD}>
                    <dt className="font-semibold text-slate-100">{g.term}</dt>
                    <dd className="mt-1 text-slate-300">{g.meaning}</dd>
                  </div>
                ))}
              </dl>
              </Collapsible>
            </Section>
          )}

          {show("keyboard") && (
            <Section section={section("keyboard")}>
              <Collapsible summary={<span className="text-sm font-medium text-slate-200">Show details</span>}>
              <dl className="grid gap-3 md:grid-cols-2">
                {KEYBOARD_NOTES.map((k) => (
                  <div key={k.keys} className={CARD}>
                    <dt className="font-semibold text-slate-100">{k.keys}</dt>
                    <dd className="mt-1 text-slate-300">{k.text}</dd>
                  </div>
                ))}
              </dl>
              </Collapsible>
            </Section>
          )}

          {show("stuck") && (
            <Section section={section("stuck")}>
              <p className={`${CARD} text-slate-300`}>{STILL_STUCK}</p>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
