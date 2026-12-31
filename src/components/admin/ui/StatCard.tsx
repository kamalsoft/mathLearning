import type { ReactNode } from "react";

// Summary figure. Uses a definition list so the label and value stay paired for screen readers.
export default function StatCard({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="surface-glass rounded-xl p-4">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-100">{value}</dd>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

// Wraps a row of StatCards in a definition list.
export function StatGrid({ children }: { children: ReactNode }) {
  // Bento: the first card is the wide headline figure; the rest fill the grid. Cards reveal as they scroll in.
  return <dl className="reveal-children grid grid-cols-2 gap-3 md:grid-cols-4 [&>:first-child]:col-span-2">{children}</dl>;
}
