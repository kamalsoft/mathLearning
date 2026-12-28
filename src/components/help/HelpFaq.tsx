"use client";

import { useEffect, useMemo, useState } from "react";
import type { FaqItem } from "@/lib/faq";
import { FAQ_CATEGORIES, filterFaq, type FaqFilterCategory } from "@/lib/faqFilter";

const HASH_PREFIX = "faq-";
const CHIP_CLASS =
  "min-h-10 rounded-full px-4 text-sm ring-1 ring-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 aria-pressed:bg-sky-500/20 aria-pressed:text-sky-100 aria-pressed:ring-sky-400/60";
const BTN_CLASS =
  "min-h-10 min-w-10 rounded-lg px-3 text-sm ring-1 ring-white/15 hover:ring-white/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400";

// Writes the hash without a history entry or a hashchange event, so it cannot loop back into openFromHash.
function syncHash(id: string | undefined) {
  const url = id ? `#${HASH_PREFIX}${id}` : window.location.pathname + window.location.search;
  window.history.replaceState(null, "", url);
}

export function HelpFaq({ items }: { items: FaqItem[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FaqFilterCategory>("All");
  const [openIds, setOpenIds] = useState<string[]>([]);
  // Helpful votes live only in this component: no network call, no storage.
  const [votes, setVotes] = useState<Record<string, "yes" | "no">>({});

  const visible = useMemo(() => filterFaq(items, query, category), [items, query, category]);
  const allVisibleOpen = visible.length > 0 && visible.every((item) => openIds.includes(item.id));

  // Open the item named in the URL hash on load and whenever the hash changes (e.g. a shared link).
  useEffect(() => {
    function openFromHash() {
      const hash = window.location.hash;
      if (!hash.startsWith(`#${HASH_PREFIX}`)) return;
      const id = decodeURIComponent(hash.slice(HASH_PREFIX.length + 1));
      const item = items.find((i) => i.id === id);
      if (!item) return;
      setQuery("");
      setCategory("All");
      setOpenIds([item.id]);
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      requestAnimationFrame(() => {
        document.getElementById(`${HASH_PREFIX}${item.id}`)?.scrollIntoView({
          block: "start",
          behavior: reduceMotion ? "auto" : "smooth",
        });
      });
    }
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [items]);

  function toggle(id: string) {
    const isOpen = openIds.includes(id);
    // One open at a time, unless every visible item is already open (Expand all).
    const next = isOpen
      ? openIds.filter((x) => x !== id)
      : allVisibleOpen
        ? [...openIds, id]
        : [id];
    setOpenIds(next);
    syncHash(isOpen ? next.at(-1) : id);
  }

  function toggleAll() {
    if (allVisibleOpen) {
      const visibleIds = new Set(visible.map((i) => i.id));
      const next = openIds.filter((id) => !visibleIds.has(id));
      setOpenIds(next);
      syncHash(next.at(-1));
    } else {
      const next = Array.from(new Set([...openIds, ...visible.map((i) => i.id)]));
      setOpenIds(next);
      syncHash(visible.at(-1)?.id);
    }
  }

  return (
    <section aria-labelledby="faq-title" className="space-y-4">
      <h2 id="faq-title" className="text-lg font-semibold">Frequently asked questions</h2>

      <div className="space-y-3 rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <label htmlFor="faq-search" className="text-sm text-slate-300">Search questions and answers</label>
            <input
              id="faq-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. demo, sign in, report"
              className="field min-h-10 w-full px-3"
            />
          </div>
          {query && (
            <button type="button" onClick={() => setQuery("")} className={BTN_CLASS}>
              Clear search
            </button>
          )}
        </div>

        <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
          {(["All", ...FAQ_CATEGORIES] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
              className={CHIP_CLASS}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p aria-live="polite" className="text-sm text-slate-300">
            {visible.length} of {items.length} questions
          </p>
          <button
            type="button"
            onClick={toggleAll}
            disabled={visible.length === 0}
            className={BTN_CLASS}
          >
            {allVisibleOpen ? "Collapse all" : "Expand all"}
          </button>
        </div>
      </div>

      {visible.length === 0 && (
        <p className="rounded-xl bg-[#131a26] p-4 text-slate-300 ring-1 ring-white/10">
          No questions match. Try a shorter word, or contact your administrator.
        </p>
      )}

      {visible.map((item) => {
        const open = openIds.includes(item.id);
        const vote = votes[item.id];
        return (
          <div
            key={item.id}
            id={`${HASH_PREFIX}${item.id}`}
            className="scroll-mt-24 rounded-xl bg-[#131a26] ring-1 ring-white/10"
          >
            <h3>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`${HASH_PREFIX}${item.id}-panel`}
                onClick={() => toggle(item.id)}
                className="flex w-full min-h-10 items-center justify-between gap-4 p-4 text-left font-medium text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-sky-400"
              >
                <span>{item.q}</span>
                <span className="flex shrink-0 items-center gap-2 text-sm font-normal text-sky-200">
                  {open ? "Hide answer" : "Show answer"}
                  <span
                    aria-hidden="true"
                    className={`inline-block transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
                  >
                    ▾
                  </span>
                </span>
              </button>
            </h3>
            <div id={`${HASH_PREFIX}${item.id}-panel`} hidden={!open} className="space-y-3 px-4 pb-4">
              <p className="text-slate-300">{item.a}</p>
              <div className="space-y-1 border-t border-white/10 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-slate-300">Was this helpful?</span>
                  {vote ? (
                    <span role="status" className="text-sm text-emerald-200">Thanks for your feedback.</span>
                  ) : (
                    <>
                      <button type="button" onClick={() => setVotes((v) => ({ ...v, [item.id]: "yes" }))} className={BTN_CLASS}>
                        Yes
                      </button>
                      <button type="button" onClick={() => setVotes((v) => ({ ...v, [item.id]: "no" }))} className={BTN_CLASS}>
                        No
                      </button>
                    </>
                  )}
                </div>
                <p className="text-xs text-slate-400">Your answer is not saved anywhere. It is only shown on this page.</p>
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}
