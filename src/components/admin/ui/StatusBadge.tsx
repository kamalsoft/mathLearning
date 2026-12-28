import type { ReactNode } from "react";

export type BadgeTone = "pending" | "approved" | "rejected" | "demo" | "neutral";

// Status is always written out as text; the colour only reinforces it.
const TONE: Record<BadgeTone, string> = {
  pending: "bg-amber-500/15 text-amber-200 ring-amber-400/40",
  approved: "bg-emerald-500/15 text-emerald-200 ring-emerald-400/40",
  rejected: "bg-rose-500/15 text-rose-200 ring-rose-400/40",
  demo: "bg-sky-500/15 text-sky-200 ring-sky-400/40",
  neutral: "bg-white/5 text-slate-200 ring-white/10",
};

export default function StatusBadge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${TONE[tone]}`}>{children}</span>
  );
}
