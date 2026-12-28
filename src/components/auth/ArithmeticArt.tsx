"use client";

// Decorative hero illustration: <n> becomes 0<n>, read right to left with a neighbour for every digit.
// The example number changes every UTC hour (same engine as the Learn section).
import { useHourlyExample } from "@/components/learn/useHourlyExample";

const CELL_X = [22, 90, 158, 226];
const FALLBACK = { multiplicand: 413, zeroPrefixed: "0413" }; // shown before the clock loads

export function ArithmeticArt() {
  const ex = useHourlyExample("x2", 3) ?? FALLBACK;
  const CELLS = ex.zeroPrefixed.split("");
  return (
    <svg viewBox="0 0 300 210" className="w-full max-w-sm" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="landing-arrow-grad" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fcd34d" />
          <stop offset="1" stopColor="#7dd3fc" />
        </linearGradient>
      </defs>

      <text x="150" y="36" textAnchor="middle" style={{ fill: "var(--text-2)" }} fontSize="13" fontFamily="system-ui, sans-serif">
        read right to left
      </text>
      <path className="landing-art-arrow" d="M 254 58 L 50 58" />
      <path className="landing-art-arrow" d="M 62 50 L 50 58 L 62 66" />

      {CELLS.map((digit, i) => {
        const x = CELL_X[i];
        const isZero = i === 0;
        return (
          <g key={i}>
            <rect
              x={x}
              y="80"
              width="56"
              height="56"
              rx="10"
              className={isZero ? "landing-art-cell landing-art-zero" : "landing-art-cell"}
            />
            <text
              x={x + 28}
              y="116"
              textAnchor="middle"
              className={isZero ? "landing-art-digit landing-art-digit-zero" : "landing-art-digit"}
            >
              {digit}
            </text>
          </g>
        );
      })}

      <text x="50" y="164" textAnchor="middle" style={{ fill: "var(--zero)" }} fontSize="12" fontFamily="system-ui, sans-serif">
        leading 0
      </text>
      <text x="200" y="164" textAnchor="middle" style={{ fill: "var(--text-2)" }} fontSize="12" fontFamily="system-ui, sans-serif">
        every digit has a neighbour
      </text>
      <text x="150" y="196" textAnchor="middle" style={{ fill: "var(--muted)" }} fontSize="12" fontFamily="system-ui, sans-serif">
        {ex.multiplicand} becomes {ex.zeroPrefixed}
      </text>
    </svg>
  );
}
