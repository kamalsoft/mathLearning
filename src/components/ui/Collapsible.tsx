import type { ReactNode } from "react";

// Folds secondary content away. Native <details>, so the keyboard and screen-reader behaviour comes free.
export default function Collapsible({ summary, count, defaultOpen = false, children }: {
  summary: ReactNode; count?: number; defaultOpen?: boolean; children: ReactNode;
}) {
  return (
    <details open={defaultOpen} className="group surface-glass min-w-0 rounded-2xl">
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-3 [&::-webkit-details-marker]:hidden [outline-offset:2px] focus-visible:[outline:2px_solid_var(--focus)]">
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          {summary}
          {count !== undefined && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs tabular-nums text-slate-300">{count}</span>}
        </span>
        <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" width="14" height="14" className="shrink-0 fill-current transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none">
          <path d="M4.2 6.2a.75.75 0 0 1 1.06 0L8 8.94l2.74-2.74a.75.75 0 1 1 1.06 1.06l-3.27 3.27a.75.75 0 0 1-1.06 0L4.2 7.26a.75.75 0 0 1 0-1.06Z" />
        </svg>
      </summary>
      <div className="space-y-4 px-5 pb-5">{children}</div>
    </details>
  );
}
