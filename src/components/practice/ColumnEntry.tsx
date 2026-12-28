"use client";

import { useEffect, useRef, useState } from "react";
import type { DrillSpec } from "@/core/types";
import { assembleAnswer, checkColumn, stage1Columns } from "@/lib/columnEntry";
import { placeName } from "@/lib/diagnosis";

type Mul1Spec = Extract<DrillSpec, { kind: "mul1" }>;
interface Props { spec: Mul1Spec; disabled?: boolean; onComplete: (assembled: string) => void }

// Column-entry mode: one box per product column, typed right → left. A correct digit locks and moves focus left.
export default function ColumnEntry({ spec, disabled, onComplete }: Props) {
  const columns = stage1Columns(spec);
  const n = columns.length;
  const [entries, setEntries] = useState<string[]>(() => Array(n).fill(""));
  const [active, setActive] = useState(0);            // index of the column being entered (0 = units)
  const [hint, setHint] = useState<string | null>(null);
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => { if (active < n) refs.current[active]?.focus(); }, [active, n]);

  const onChange = (i: number, raw: string) => {
    const digit = raw.replace(/\D/g, "").slice(-1);
    const next = [...entries];
    next[i] = digit;
    setEntries(next);
    if (digit === "") { setHint(null); return; }
    if (checkColumn(columns[i].digitOut, digit)) {
      setHint(null);
      setActive(i + 1);
      if (i + 1 === n) onComplete(assembleAnswer(next));
    } else {
      setHint(`Not ${placeName(i)} yet. Formula: ${columns[i].formula}${columns[i].carryIn ? ` (carry in ${columns[i].carryIn})` : ""}`);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2 font-mono">
        {/* Rendered left → right so it reads like a number; entry runs right → left. */}
        {Array.from({ length: n }, (_, k) => n - 1 - k).map((i) => {
          const locked = i < active;
          const enabled = i === active && !disabled;
          return (
            <label key={i} className="flex flex-col items-center gap-1 text-xs text-slate-400">
              <input
                ref={(el) => { refs.current[i] = el; }}
                className="field min-h-10 w-12 text-center text-xl"
                inputMode="numeric"
                autoComplete="off"
                value={entries[i]}
                disabled={!enabled}
                readOnly={locked}
                aria-label={`${placeName(i)} digit`}
                onChange={(e) => onChange(i, e.target.value)}
              />
              {placeName(i)}
            </label>
          );
        })}
      </div>
      {hint && <p role="alert" className="text-sm text-amber-200">{hint}</p>}
    </div>
  );
}
