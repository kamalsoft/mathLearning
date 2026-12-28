"use client";

import { useEffect, useState } from "react";
import type { FaqItem } from "@/lib/faq";
import { FAQ } from "@/lib/faq";

const HASH_PREFIX = "faq-";
const BTN_CLASS =
  "min-h-10 min-w-10 rounded-lg px-3 text-sm ring-1 ring-white/15 hover:ring-white/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]";

// Writes the hash without a history entry or a hashchange event, so it cannot loop back into openFromHash.
function syncHash(id: string | undefined) {
  const url = id ? `#${HASH_PREFIX}${id}` : window.location.pathname + window.location.search;
  window.history.replaceState(null, "", url);
}

// The list only shows the items the search and category filter let through (see HelpCenter).
export function HelpFaq({ items }: { items: FaqItem[] }) {
  const [openIds, setOpenIds] = useState<string[]>([]);

  const allVisibleOpen = items.length > 0 && items.every((item) => openIds.includes(item.id));

  // Open the question named in the URL hash on load and whenever the hash changes (e.g. a shared link).
  useEffect(() => {
    function openFromHash() {
      const hash = window.location.hash;
      if (!hash.startsWith(`#${HASH_PREFIX}`)) return;
      const id = decodeURIComponent(hash.slice(HASH_PREFIX.length + 1));
      const item = FAQ.find((i) => i.id === id);
      if (!item) return;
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
  }, []);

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
      const visibleIds = new Set(items.map((i) => i.id));
      const next = openIds.filter((id) => !visibleIds.has(id));
      setOpenIds(next);
      syncHash(next.at(-1));
    } else {
      const next = Array.from(new Set([...openIds, ...items.map((i) => i.id)]));
      setOpenIds(next);
      syncHash(items.at(-1)?.id);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-300">Each question opens its answer. Choose a question to read it.</p>
        <button type="button" onClick={toggleAll} disabled={items.length === 0} className={BTN_CLASS}>
          {allVisibleOpen ? "Collapse all" : "Expand all"}
        </button>
      </div>

      {items.length === 0 && (
        <p className="rounded-xl bg-[#131a26] p-4 text-slate-300 ring-1 ring-white/10">
          No questions match. Try a shorter word, or contact your administrator.
        </p>
      )}

      {items.map((item) => {
        const open = openIds.includes(item.id);
        return (
          <div
            key={item.id}
            id={`${HASH_PREFIX}${item.id}`}
            className="scroll-mt-24 rounded-xl bg-[#131a26] ring-1 ring-white/10"
          >
            <h4>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`${HASH_PREFIX}${item.id}-panel`}
                onClick={() => toggle(item.id)}
                className="flex w-full min-h-10 flex-col items-start gap-2 p-4 text-left font-medium text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[var(--focus)] sm:flex-row sm:items-center sm:justify-between sm:gap-4"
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
            </h4>
            <div id={`${HASH_PREFIX}${item.id}-panel`} hidden={!open} className="space-y-3 px-4 pb-4">
              <p className="text-slate-300">{item.a}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
