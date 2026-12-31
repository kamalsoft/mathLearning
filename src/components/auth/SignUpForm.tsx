"use client";

import { useId, useState, type FormEvent } from "react";
import { profileDefaults, validateProfileForm, type ProfileFormValues } from "@/lib/profileForm";
import { Field, FormStatus } from "./Field";
import ProfileFields from "./ProfileFields";
import AuthShell from "./AuthShell";
import SocialButtons, { type SocialProvider } from "./SocialButtons";
import SubmitButton from "@/components/ui/SubmitButton";

function browserTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export default function SignUpForm({ onSuccess, onSignIn, onSocial }: { onSuccess: () => void; onSignIn: () => void; onSocial?: (provider: SocialProvider) => void }) {
  const uid = useId();
  const [values, setValues] = useState<ProfileFormValues>(() => profileDefaults(browserTimezone()));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingName, setPendingName] = useState<string | null>(null);

  const patch = (p: Partial<ProfileFormValues>) => setValues((v) => ({ ...v, ...p }));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const check = validateProfileForm(values, "signup");
    setErrors(check.fields);
    if (!check.ok) {
      setFormError("Please fix the highlighted fields.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(check.payload) });
      if (res.status === 201) {
        const body = (await res.json().catch(() => ({}))) as { pending?: boolean; user?: { name?: string } };
        // Pending accounts get no session cookie, so show the approval notice here instead of entering the app.
        if (body.pending) setPendingName(body.user?.name ?? values.name.trim());
        else onSuccess();
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
      if (body.fields) setErrors(body.fields);
      setFormError(body.error ?? `Sign-up failed (HTTP ${res.status}). Try again.`);
    } catch {
      setFormError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (pendingName !== null) {
    return (
      <AuthShell>
        <div className="mx-auto max-w-md space-y-6">
          <FormStatus message={`Thanks, ${pendingName}. Your access request is waiting for review by the administrator. You can sign in once it is accepted.`} tone="ok" />
          <button type="button" className="btn btn-primary min-h-10 px-5" onClick={onSuccess}>Back to home</button>
        </div>
      </AuthShell>
    );
  }

  const passwordId = `${uid}-password`;
  return (
    <AuthShell>
      <form onSubmit={submit} noValidate className="space-y-6" aria-labelledby={`${uid}-title`}>
        <div>
          <h2 id={`${uid}-title`} className="text-xl font-semibold">Create your account</h2>
        </div>
        <FormStatus message={formError} tone="error" />
        <SocialButtons onSocial={onSocial} />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${uid}-name`} label="Name" error={errors.name}>
            {(a) => <input {...a} autoComplete="name" className="field w-full" value={values.name} disabled={busy} onChange={(e) => patch({ name: e.target.value })} />}
          </Field>
          <Field id={`${uid}-email`} label="Email" error={errors.email}>
            {(a) => <input {...a} type="email" autoComplete="email" className="field w-full" value={values.email} disabled={busy} onChange={(e) => patch({ email: e.target.value })} />}
          </Field>
          <div className="sm:col-span-2">
            <Field id={passwordId} label="Password" hint={`At least 10 characters. Use a phrase you will remember.`} error={errors.password}>
              {(a) => (
                <div className="flex gap-2">
                  <input {...a} type={showPassword ? "text" : "password"} autoComplete="new-password" className="field min-w-0 flex-1"
                    value={values.password} disabled={busy} onChange={(e) => patch({ password: e.target.value })} />
                  <button type="button" className="btn shrink-0" aria-controls={passwordId} aria-pressed={showPassword}
                    onClick={() => setShowPassword((s) => !s)}>
                    {showPassword ? "Hide password" : "Show password"}
                  </button>
                </div>
              )}
            </Field>
          </div>
        </div>

        <ProfileFields values={values} errors={errors} onChange={patch} disabled={busy} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" className="btn min-h-10" onClick={onSignIn}>Already have an account? Sign in</button>
          <SubmitButton busy={busy} label="Create account" busyLabel="Creating account…" className="min-h-10 px-5" />
        </div>
      </form>
    </AuthShell>
  );
}
