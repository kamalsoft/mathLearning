"use client";

import { useEffect, useMemo, useState } from "react";
import { useStudio } from "../StudioProvider";
import { bannersFor, type BannerTarget } from "@/lib/banners";
import { DEFAULT_RULES, type RulesConfig } from "@/lib/rules";

const TONE: Record<"info" | "success" | "warning", string> = {
  info: "ring-sky-400/40 bg-sky-400/10",
  success: "ring-emerald-400/40 bg-emerald-400/10",
  warning: "ring-amber-400/40 bg-amber-400/10",
};

// Dismissals live in component state, so they last for this page session only.
export default function BannerStack() {
  const { state } = useStudio();
  const [rules, setRules] = useState<RulesConfig>(DEFAULT_RULES);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch("/api/rules").then((r) => (r.ok ? r.json() : null)).then((j: RulesConfig | null) => { if (j) setRules(j); }).catch(() => undefined);
  }, []);

  const banners = useMemo(() => (state ? bannersFor(state, rules, new Date()) : []), [state, rules]);
  const visible = banners.filter((b) => !dismissed.has(b.id));
  if (visible.length === 0) return null;

  const go = (target: BannerTarget) => window.dispatchEvent(new CustomEvent("studio:navigate", { detail: target }));

  return (
    <div className="space-y-2" aria-live="polite">
      {visible.map((b) => (
        <div key={b.id} role="status" className={`flex flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm ring-1 sm:px-4 sm:py-3 ${TONE[b.tone]}`}>
          <p><span className="sr-only">{b.tone}: </span>{b.text}</p>
          <div className="flex gap-2">
            {b.action && (
              <button type="button" onClick={() => go(b.action!.target)} className="rounded-lg px-3 py-1 text-xs ring-1 ring-white/20 hover:bg-white/10">{b.action.label}</button>
            )}
            <button type="button" onClick={() => setDismissed((d) => new Set(d).add(b.id))} className="rounded-lg px-3 py-1 text-xs text-slate-300 hover:bg-white/10">Dismiss</button>
          </div>
        </div>
      ))}
    </div>
  );
}
