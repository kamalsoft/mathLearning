import type { ReactNode } from "react";

export interface AdminNavItem { id: string; label: string }
export interface AdminNavGroup { label: string; items: readonly AdminNavItem[] }

// Sidebar on md and up; below md the same nav becomes a horizontally scrolling top bar.
// Navigation is a plain nav of buttons with aria-current, so each view stays a normal page section.
export default function AdminShell({ groups, active, onSelect, children }: {
  groups: readonly AdminNavGroup[]; active: string; onSelect: (id: string) => void; children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[14rem_minmax(0,1fr)] md:items-start">
      <nav aria-label="Admin sections" className="min-w-0 md:sticky md:top-4">
        <div className="surface-glass -mx-1 flex gap-4 overflow-x-auto rounded-2xl p-2 md:mx-0 md:block md:space-y-5 md:overflow-visible">
          {groups.map((group) => (
            <div key={group.label} className="flex shrink-0 items-center gap-1 md:block">
              <p className="hidden px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-400 md:block">{group.label}</p>
              <ul className="flex gap-1 md:flex-col">
                {group.items.map((item) => {
                  const current = item.id === active;
                  return (
                    <li key={item.id}>
                      <button type="button" aria-current={current ? "page" : undefined} onClick={() => onSelect(item.id)}
                        className={`flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition duration-200 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 [outline-offset:2px] focus-visible:[outline:2px_solid_var(--focus)] ${current ? "bg-sky-500/15 text-sky-100 ring-1 ring-sky-400/40" : "text-slate-300 hover:bg-[var(--ink-soft)] hover:text-slate-100"}`}>
                        {item.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>
      <div className="min-w-0 space-y-6">{children}</div>
    </div>
  );
}
