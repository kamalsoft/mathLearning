import type { HelpSection } from "@/lib/helpContent";

// Section index: a horizontal scrolling row of underlined links on small screens, a sticky list beside the content from lg up.
// The links are underlined below lg so they do not look like the filter chips above the guides.
export function HelpSectionIndex({ sections }: { sections: HelpSection[] }) {
  return (
    <nav
      aria-label="Help sections"
      className="-mx-4 overflow-x-auto px-4 pb-1 lg:sticky lg:top-6 lg:mx-0 lg:self-start lg:overflow-visible lg:px-0"
    >
      <ul className="flex gap-2 lg:flex-col lg:gap-1">
        {sections.map((s) => (
          <li key={s.id} className="shrink-0 lg:shrink">
            <a
              href={`#help-${s.id}`}
              className="flex min-h-10 items-center rounded-lg px-3 text-sm text-sky-200 underline underline-offset-4 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] lg:text-slate-200 lg:no-underline"
            >
              {s.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
