"use client";

import type { ReactNode } from "react";

export interface FieldAria {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": true | undefined;
}

// Label, optional hint and error text for one input. The child receives the ids to spread onto the control.
export function Field({ id, label, hint, error, children }: {
  id: string; label: string; hint?: string; error?: string; children: (aria: FieldAria) => ReactNode;
}) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm text-slate-200">{label}</label>
      {hint && <p id={`${id}-hint`} className="text-xs text-slate-400">{hint}</p>}
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {error && <p id={`${id}-error`} className="text-xs text-rose-300">{error}</p>}
    </div>
  );
}

// Live region for form-level messages. role=alert only for errors so screen readers announce them once.
export function FormStatus({ message, tone }: { message: string | null; tone: "error" | "ok" }) {
  if (!message) return <p aria-live="polite" className="sr-only" />;
  return (
    <p role={tone === "error" ? "alert" : undefined} aria-live="polite"
      className={`rounded-lg p-3 text-sm ${tone === "error" ? "bg-rose-500/10 text-rose-200 ring-1 ring-rose-400/30" : "bg-emerald-500/10 text-emerald-200 ring-1 ring-emerald-400/30"}`}>
      {message}
    </p>
  );
}
