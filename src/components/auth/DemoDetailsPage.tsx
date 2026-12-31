"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { FormStatus } from "./Field";
import {
  DEMO_DETAILS_ORDER, demoDetailsBlocker, demoDetailsErrors,
  type DemoDetailsKey, type DemoDetailsValues, type Willingness,
} from "@/lib/demoDetailsRules";

// Start timing as large cards. The first option carries the description; each card is one radio in one fieldset.
const TIMING: { value: Willingness; label: string; hint: string }[] = [
  { value: "now", label: "Now", hint: "I want to practise today." },
  { value: "one_month", label: "In about a month", hint: "I am planning ahead." },
  { value: "three_months", label: "In about three months", hint: "A longer-term goal." },
  { value: "exploring", label: "Just exploring", hint: "I am still deciding." },
];

// Text input with its label, hint and error text. The error sits under the field and is linked with aria-describedby.
function TextField({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">{label}</label>
      {hint && <p id={`${id}-hint`} className="text-xs text-slate-600">{hint}</p>}
      {children}
      {error && <p id={`${id}-error`} className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}

// Before the demo starts, the visitor gives their details. Nothing is skipped: the demo starts only after this form is sent.
export default function DemoDetailsPage({ onStarted, onBack }: { onStarted: () => void; onBack: () => void }) {
  const uid = useId();
  const [v, setV] = useState<DemoDetailsValues>({ name: "", email: "", phone: "", willingness: null, consent: false });
  const [touched, setTouched] = useState<Partial<Record<DemoDetailsKey, true>>>({});
  const [attempted, setAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Partial<Record<DemoDetailsKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const errors = demoDetailsErrors(v);
  const blocker = demoDetailsBlocker(v);
  // aria-disabled, not disabled: a disabled button cannot be focused or submit, so the submit check below could never run.
  const blocked = blocker !== null;
  const shown = (k: DemoDetailsKey): string | undefined => (attempted || touched[k] ? errors[k] ?? serverErrors[k] : serverErrors[k]);

  const fieldId = (k: DemoDetailsKey) => (k === "willingness" ? `${uid}-timing-${TIMING[0].value}` : `${uid}-${k}`);
  const focusFirst = (keys: DemoDetailsKey[]) => {
    const first = DEMO_DETAILS_ORDER.find((k) => keys.includes(k));
    if (first) document.getElementById(fieldId(first))?.focus();
  };
  const blur = (k: DemoDetailsKey) => setTouched((t) => ({ ...t, [k]: true }));

  function set(p: Partial<DemoDetailsValues>) {
    setV((cur) => ({ ...cur, ...p }));
    setServerErrors({});
    setFormError(null);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAttempted(true);
    setFormError(null);
    const bad = Object.keys(demoDetailsErrors(v)) as DemoDetailsKey[];
    if (bad.length > 0) { focusFirst(bad); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: v.name.trim(), email: v.email.trim(), phone: v.phone.trim(), willingness: v.willingness, marketingConsent: v.consent }),
      });
      if (res.ok) { onStarted(); return; }
      const data = (await res.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
      if (res.status === 422 && data.fields) {
        const mapped: Partial<Record<DemoDetailsKey, string>> = {};
        for (const k of DEMO_DETAILS_ORDER) if (data.fields[k]) mapped[k] = demoDetailsErrors(v)[k] ?? data.fields[k];
        setServerErrors(mapped);
        setFormError(data.error ?? "Please fix the highlighted fields.");
        focusFirst(Object.keys(mapped) as DemoDetailsKey[]);
      } else {
        setFormError(data.error ?? "The demo is unavailable right now. Try again in a moment.");
      }
    } catch {
      setFormError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const inputClass = "mt-1 min-h-10 w-full rounded-lg bg-white px-3 py-2 text-base text-slate-900 ring-1 ring-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-600 sm:text-sm";
  const sectionClass = "space-y-4 rounded-2xl bg-white p-4 ring-1 ring-slate-200 sm:p-6";
  const timingError = shown("willingness");

  return (
    <div data-theme="light" className="theme-surface">
      <main className="mx-auto w-full max-w-xl space-y-6 px-4 py-6 sm:p-6">
        <button type="button" className="btn min-h-10 text-sm" onClick={onBack} disabled={busy}>← Back to home</button>

        <div className="space-y-2">
          <h1 className="text-2xl font-semibold text-slate-900">Start your demo</h1>
          <p className="text-sm text-slate-700">We&apos;ll ask only what we need. Your demo progress resets after 24 hours.</p>
        </div>

        <form noValidate onSubmit={submit} aria-label="Demo details" className="space-y-5">
          <section aria-labelledby={`${uid}-about`} className={sectionClass}>
            <h2 id={`${uid}-about`} className="text-base font-semibold text-slate-900">About you</h2>

            <TextField id={`${uid}-name`} label="Name" error={shown("name")}>
              <input id={`${uid}-name`} type="text" className={inputClass} autoComplete="name" value={v.name} disabled={busy}
                required aria-invalid={shown("name") ? true : undefined}
                aria-describedby={shown("name") ? `${uid}-name-error` : undefined}
                onChange={(e) => set({ name: e.target.value })} onBlur={() => blur("name")} />
            </TextField>

            <TextField id={`${uid}-email`} label="Email" hint="We use it to create your demo account." error={shown("email")}>
              <input id={`${uid}-email`} type="email" className={inputClass} autoComplete="email" inputMode="email" value={v.email} disabled={busy}
                required aria-invalid={shown("email") ? true : undefined}
                aria-describedby={[`${uid}-email-hint`, shown("email") ? `${uid}-email-error` : null].filter(Boolean).join(" ")}
                onChange={(e) => set({ email: e.target.value })} onBlur={() => blur("email")} />
            </TextField>

            <TextField id={`${uid}-phone`} label="Phone (optional)" error={shown("phone")}>
              <input id={`${uid}-phone`} type="tel" className={inputClass} autoComplete="tel" inputMode="tel" value={v.phone} disabled={busy}
                aria-invalid={shown("phone") ? true : undefined}
                aria-describedby={shown("phone") ? `${uid}-phone-error` : undefined}
                onChange={(e) => set({ phone: e.target.value })} onBlur={() => blur("phone")} />
            </TextField>
          </section>

          <section aria-labelledby={`${uid}-learning`} className={sectionClass}>
            <h2 id={`${uid}-learning`} className="text-base font-semibold text-slate-900">Learning</h2>
            <fieldset className="space-y-2" aria-invalid={timingError ? true : undefined}
              aria-describedby={timingError ? `${uid}-timing-error` : undefined}>
              <legend className="mb-2 text-sm font-medium text-slate-800">When would you like to start? (required)</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {TIMING.map((t) => (
                  <label key={t.value} className="block cursor-pointer">
                    <input id={`${uid}-timing-${t.value}`} type="radio" name={`${uid}-timing`} value={t.value} className="peer sr-only"
                      checked={v.willingness === t.value} disabled={busy}
                      onChange={() => set({ willingness: t.value })} onBlur={() => blur("willingness")} />
                    <span className="flex min-h-14 flex-col justify-center gap-0.5 rounded-xl bg-white p-4 text-slate-900 ring-1 ring-slate-300 motion-safe:transition-colors hover:ring-slate-500
                      peer-checked:bg-sky-50 peer-checked:ring-2 peer-checked:ring-sky-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-600">
                      <span className="font-semibold">{t.label}</span>
                      <span className="text-sm text-slate-600">{t.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              {timingError && <p id={`${uid}-timing-error`} className="text-sm text-rose-700">{timingError}</p>}
            </fieldset>
          </section>

          <div className="space-y-2">
            <label className="flex min-h-10 cursor-pointer items-start gap-3 text-sm text-slate-900">
              <input type="checkbox" checked={v.consent} disabled={busy} onChange={(e) => set({ consent: e.target.checked })}
                className="mt-0.5 size-5 shrink-0 accent-sky-600" aria-describedby={`${uid}-privacy`} />
              Send me offers and updates by email
            </label>
            <p id={`${uid}-privacy`} className="rounded-lg bg-slate-100 p-3 text-xs text-slate-700">
              Optional. Leave it unticked for no marketing email. We use your details only to run the demo and for the updates you agree to here.
            </p>
          </div>

          <FormStatus message={formError} tone="error" />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p id={`${uid}-reason`} className="text-sm text-slate-700" aria-live="polite">{blocked ? blocker : ""}</p>
            <button type="submit" className="btn btn-primary submit-morph min-h-10 px-5 font-semibold sm:shrink-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              aria-disabled={blocked || busy ? true : undefined} aria-describedby={blocked ? `${uid}-reason` : undefined}
              aria-busy={busy || undefined} disabled={busy}>
              <span className="submit-spinner" aria-hidden="true" data-busy={busy || undefined} />
              <span>{busy ? "Starting demo…" : "Start demo"}</span>
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
