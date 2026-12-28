import { useId } from "react";
import type { WeekPoint } from "@/lib/progressSeries";

const W = 560, H = 220, PAD = { l: 48, r: 16, t: 16, b: 36 };

// Accuracy per ISO week as an inline SVG line, with a text table fallback for screen readers and copy-paste.
export default function ProgressChart({ series }: { series: WeekPoint[] }) {
  const titleId = useId();
  const descId = useId();
  if (series.length === 0) return <p className="text-sm text-slate-400">No attempts yet. Finish a sprint or a quiz to see your weekly progress.</p>;

  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (series.length === 1 ? innerW / 2 : (i / (series.length - 1)) * innerW);
  const y = (v: number) => PAD.t + (1 - Math.min(1, Math.max(0, v))) * innerH;
  const points = series.map((p, i) => `${x(i).toFixed(1)},${y(p.accuracy).toFixed(1)}`).join(" ");
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const secs = (v: number | null) => (v === null ? "—" : `${v} s`);
  const last = series[series.length - 1];

  return (
    <figure className="space-y-3">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={titleId} aria-describedby={descId} className="w-full max-w-2xl">
        <title id={titleId}>Weekly accuracy</title>
        <desc id={descId}>Accuracy by ISO week, from {series[0].label} to {last.label}. Latest {pct(last.accuracy)}.</desc>
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} style={{ stroke: "var(--border)" }} />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fontSize="12" style={{ fill: "var(--muted)" }}>{pct(v)}</text>
          </g>
        ))}
        <polyline points={points} fill="none" style={{ stroke: "var(--focus)" }} strokeWidth="2" />
        {series.map((p, i) => (
          <circle key={p.label} cx={x(i)} cy={y(p.accuracy)} r="4" style={{ fill: "var(--focus)" }}>
            <title>{`${p.label}: ${pct(p.accuracy)} accuracy, median ${secs(p.medianSec)}`}</title>
          </circle>
        ))}
        {series.map((p, i) => (
          <text key={p.label} x={x(i)} y={H - 12} textAnchor="middle" fontSize="11" style={{ fill: "var(--muted)" }}>{p.label}</text>
        ))}
      </svg>
      <table className="w-full max-w-2xl text-left text-sm">
        <caption className="sr-only">Weekly accuracy and median time per item</caption>
        <thead className="text-slate-400">
          <tr><th scope="col" className="py-1 pr-4 font-normal">Week</th><th scope="col" className="py-1 pr-4 font-normal">Accuracy</th><th scope="col" className="py-1 font-normal">Median time</th></tr>
        </thead>
        <tbody>
          {series.map((p) => (
            <tr key={p.label} className="border-t border-white/10">
              <th scope="row" className="py-1 pr-4 font-normal text-slate-300">{p.label}</th>
              <td className="py-1 pr-4">{pct(p.accuracy)}</td>
              <td className="py-1">{secs(p.medianSec)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
