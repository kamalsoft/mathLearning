export type StageItem = { readonly stage: number; readonly title: string; readonly text: string };
export type StageStatus = "current" | "unlocked" | "locked";

const CHIP: Record<StageStatus, { cls: string; label: string }> = {
  current: { cls: "landing-chip landing-chip-current", label: "Current" },
  unlocked: { cls: "landing-chip landing-chip-done", label: "Unlocked" },
  locked: { cls: "landing-chip landing-chip-locked", label: "Locked" },
};

// Bento grid of the five levels. `level` is the learner's current stage: lower stages read as unlocked,
// higher stages as locked. Without it (public pages) no status is shown.
export function LevelBento({ items, level }: { items: readonly StageItem[]; level?: number }) {
  return (
    <ol className="levels-v2 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      {items.map((c, i) => {
        const status: StageStatus | null = level === undefined ? null : c.stage === level ? "current" : c.stage < level ? "unlocked" : "locked";
        const span = i < 2 ? "lg:col-span-3" : "lg:col-span-2";
        const state = status === "current" ? "landing-current" : status === "locked" ? "landing-locked" : "";
        return (
          <li key={c.stage} className={`landing-panel landing-glass landing-lift landing-reveal min-w-0 rounded-2xl p-5 ring-1 ring-white/10 ${span} ${state}`}>
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
              <span aria-hidden="true" className={`landing-display landing-numeral ${status === "current" ? "landing-gradient-text" : "text-slate-400"}`}>{c.stage}</span>
              {status && (
                <span className={CHIP[status].cls}>
                  {status === "locked" && (
                    <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" className="h-3 w-3 fill-current"><path d="M4 7V5a4 4 0 1 1 8 0v2h.5A1.5 1.5 0 0 1 14 8.5v5A1.5 1.5 0 0 1 12.5 15h-9A1.5 1.5 0 0 1 2 13.5v-5A1.5 1.5 0 0 1 3.5 7H4Zm2 0h4V5a2 2 0 1 0-4 0v2Z" /></svg>
                  )}
                  {CHIP[status].label}
                </span>
              )}
            </div>
            <p className="mt-4 text-xs font-medium uppercase tracking-wide text-slate-400">Stage {c.stage}</p>
            <h3 className="mt-1 text-lg font-semibold text-slate-100">{c.title}</h3>
            <p className="mt-2 text-sm text-slate-300">{c.text}</p>
            {status === "locked" && <p className="mt-3 text-xs text-slate-400">Opens after Stage {c.stage - 1} reaches its accuracy target.</p>}
          </li>
        );
      })}
    </ol>
  );
}
