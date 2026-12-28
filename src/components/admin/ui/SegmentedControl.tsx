// Pick one of a few views. Each option is a toggle button with aria-pressed, so screen readers hear the current choice.
export interface SegmentOption<T extends string> { value: T; label: string; count?: number }

export default function SegmentedControl<T extends string>({ label, options, value, onChange }: {
  label: string; options: readonly SegmentOption<T>[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-white/5 p-1 ring-1 ring-white/10">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={`min-h-10 rounded-lg px-3 text-sm font-medium transition ${value === o.value ? "bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40" : "text-slate-300 hover:bg-white/5"}`}>
          {o.label}
          {o.count !== undefined && <span className="ml-2 tabular-nums text-slate-400">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
