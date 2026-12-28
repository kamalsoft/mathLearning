"use client";

import { useId, useState, type FormEvent } from "react";
import { Field, FormStatus } from "./Field";

export type Willingness = "now" | "one_month" | "three_months" | "exploring";

const OPTIONS: { value: Willingness; label: string }[] = [
  { value: "now", label: "Now" },
  { value: "one_month", label: "In about a month" },
  { value: "three_months", label: "In about three months" },
  { value: "exploring", label: "Just exploring" },
];

// Short form shown before "Try the demo" starts. Errors from the server map onto the fields by name.
export function DemoLeadForm({ onSubmit, onCancel, busy, serverErrors, formError }: {
  onSubmit: (lead: { name: string; email: string; phone: string; willingness: Willingness; marketingConsent: boolean }) => void;
  onCancel: () => void;
  busy: boolean;
  serverErrors: Record<string, string>;
  formError: string | null;
}) {
  const uid = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [willingness, setWillingness] = useState<Willingness>("exploring");
  const [consent, setConsent] = useState(false);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const errors = { ...serverErrors, ...localErrors };

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = "Enter your name.";
    if (!email.trim()) next.email = "Enter your email.";
    setLocalErrors(next);
    if (Object.keys(next).length > 0) return;
    onSubmit({ name: name.trim(), email: email.trim(), phone: phone.trim(), willingness, marketingConsent: consent });
  }

  const inputClass = "min-h-10 w-full rounded-lg bg-white px-3 py-2 text-slate-900 ring-1 ring-slate-300 focus:ring-2 focus:ring-sky-500";

  return (
    <form noValidate onSubmit={submit} aria-labelledby={`${uid}-title`} className="mt-4 space-y-4">
      <h3 id={`${uid}-title`} className="text-base font-semibold text-slate-100">Before you start the demo</h3>
      <Field id={`${uid}-name`} label="Name" error={errors.name}>
        {(aria) => <input {...aria} className={inputClass} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field id={`${uid}-email`} label="Email" error={errors.email}>
        {(aria) => <input {...aria} type="email" className={inputClass} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
      </Field>
      <Field id={`${uid}-phone`} label="Phone (optional)" error={errors.phone}>
        {(aria) => <input {...aria} type="tel" className={inputClass} autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm text-slate-200">When would you like to start?</legend>
        {OPTIONS.map((o) => (
          <label key={o.value} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm text-slate-200">
            <input type="radio" name={`${uid}-willingness`} value={o.value} checked={willingness === o.value} onChange={() => setWillingness(o.value)} className="size-5" />
            {o.label}
          </label>
        ))}
      </fieldset>
      <div>
        <label className="flex min-h-10 cursor-pointer items-start gap-3 text-sm text-slate-200">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-5" aria-describedby={`${uid}-privacy`} />
          Send me offers and updates by email
        </label>
        <p id={`${uid}-privacy`} className="ml-8 text-xs text-slate-400">Your details are used only for the updates you agree to here. Leave the box unticked to skip them.</p>
      </div>
      <FormStatus message={formError} tone="error" />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary min-h-10 px-5" disabled={busy}>{busy ? "Starting demo…" : "Start the demo"}</button>
        <button type="button" className="btn min-h-10 px-5" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}
