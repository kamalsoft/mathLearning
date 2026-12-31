"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Field, FormStatus } from "./Field";
import AuthShell from "./AuthShell";
import SocialButtons, { oauthErrorMessage, type SocialProvider } from "./SocialButtons";
import SubmitButton from "@/components/ui/SubmitButton";

export default function SignInForm({ onSuccess, onSignUp, onSocial }: { onSuccess: () => void; onSignUp: () => void; onSocial?: (provider: SocialProvider) => void }) {
  const uid = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [authNote, setAuthNote] = useState<string | null>(null);

  // The OAuth callback returns here with ?auth_error=<code>. Show it once, then drop it from the address bar.
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("auth_error");
    if (!code) return;
    setAuthNote(oauthErrorMessage(code));
    url.searchParams.delete("auth_error");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/signin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
      if (res.ok) {
        onSuccess();
        return;
      }
      // The API's message is shown as-is: generic for wrong details, plain text for the 429 rate limit.
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? `Sign-in failed (HTTP ${res.status}). Try again.`);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <form onSubmit={submit} noValidate className="mx-auto max-w-md space-y-6" aria-labelledby={`${uid}-title`}>
        <div>
          <h2 id={`${uid}-title`} className="text-xl font-semibold">Sign in</h2>
          <p className="text-sm text-slate-300">Welcome back. Your progress is saved to your account.</p>
        </div>
        <FormStatus message={error ?? authNote} tone="error" />
        <SocialButtons onSocial={onSocial} />
        <Field id={`${uid}-email`} label="Email">
          {(a) => <input {...a} type="email" autoComplete="email" className="field w-full" value={email} disabled={busy} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <Field id={`${uid}-password`} label="Password">
          {(a) => <input {...a} type="password" autoComplete="current-password" className="field w-full" value={password} disabled={busy} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" className="btn min-h-10" onClick={onSignUp}>New here? Sign up</button>
          <SubmitButton busy={busy} label="Sign in" busyLabel="Signing in…" className="min-h-10 px-5" />
        </div>
      </form>
    </AuthShell>
  );
}
