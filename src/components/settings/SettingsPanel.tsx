"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Field, FormStatus } from "@/components/auth/Field";
import ProfileFields from "@/components/auth/ProfileFields";
import Inbox from "@/components/messages/Inbox";
import { valuesFromUser, validateProfileForm, type ProfileFormValues } from "@/lib/profileForm";
import { DEFAULT_THEME, resolveTheme, saveTheme, type EffectiveTheme, type ThemeChoice } from "@/lib/theme";
import SubmitButton from "@/components/ui/SubmitButton";
import Collapsible from "@/components/ui/Collapsible";

// One line per setting: what it changes.
const EXPLAIN = {
  name: "Shown on your dashboard and in reports.",
  ageBand: "Stored on your profile for reporting.",
  studyLevel: "Stored on your profile for reporting.",
  goal: "Your own note on what you want to achieve. Saved only to your profile.",
  dailyMinutes: "Your target length for each day's practice.",
  timezone: "Used to work out your local day for practice and reminders.",
};

const THEME_OPTIONS: { value: ThemeChoice; label: string; text: string }[] = [
  { value: "light", label: "Light", text: "Light backgrounds with dark text." },
  { value: "dark", label: "Dark", text: "Dark backgrounds with light text." },
  { value: "system", label: "System", text: "Follows your device's light or dark setting." },
];

// The choice is saved on the account (PATCH /api/auth/me). AuthProvider applies it and keeps the browser copy in step.
// Demo accounts always see Light, so their choice is shown as fixed rather than as a control that does nothing.
function AppearanceSection() {
  const uid = useId();
  const { user, refresh } = useAuth();
  const account: ThemeChoice = user?.theme ?? DEFAULT_THEME;
  const [choice, setChoice] = useState<ThemeChoice>(account);
  const [effective, setEffective] = useState<EffectiveTheme>("light");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setChoice(account), [account]);

  useEffect(() => {
    if (user?.isDemo) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setEffective(resolveTheme(choice, mq.matches));
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [choice, user?.isDemo]);

  if (user?.isDemo) {
    return (
      <div className="rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10">
        <h3 id={`${uid}-appearance`} className="text-sm font-semibold text-slate-200">Appearance</h3>
        <p className="mt-3 text-sm text-slate-200">Light (demo)</p>
        <p className="mt-1 text-xs text-slate-400">The demo always uses the light theme. Sign up to choose Light, Dark or System.</p>
      </div>
    );
  }

  async function pick(next: ThemeChoice) {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ theme: next }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        // The selection stays on the previous choice.
        setError(body.error ?? `Could not save the theme (HTTP ${res.status}).`);
        return;
      }
      setChoice(next);
      saveTheme(next);
      await refresh();
    } catch {
      setError("Could not reach the server. The theme is not changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10">
      <h3 id={`${uid}-appearance`} className="text-sm font-semibold text-slate-200">Appearance</h3>
      <div role="radiogroup" aria-labelledby={`${uid}-appearance`} className="mt-3 grid gap-2 sm:grid-cols-3">
        {THEME_OPTIONS.map((o) => (
          <label key={o.value} className={`flex min-h-10 cursor-pointer flex-col gap-1 rounded-lg p-3 ring-1 ${choice === o.value ? "bg-sky-500/20 ring-sky-400/40" : "ring-white/10 hover:bg-white/5"}`}>
            <span className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <input type="radio" name={`${uid}-theme`} value={o.value} checked={choice === o.value} disabled={busy} onChange={() => pick(o.value)} className="h-4 w-4 accent-sky-500" />
              {o.label}
            </span>
            <span className="text-xs text-slate-400">{o.text}</span>
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
      <p className="mt-3 text-xs text-slate-400" aria-live="polite">Showing: <span className="text-slate-200">{effective === "dark" ? "Dark" : "Light"}</span> theme. The landing and levels pages always use Light.</p>
    </div>
  );
}

// shown: demo visitors only; 'appearance' and 'account' (name and profile). Undefined = both.
export default function SettingsPanel({ shown }: { shown?: string[] } = {}) {
  const { user, refresh, signOut } = useAuth();
  if (!user) return null;
  return <SettingsForm key={user.id} initial={valuesFromUser(user)} email={user.email} role={user.role} refresh={refresh} signOut={signOut} shown={shown} />;
}

function SettingsForm({ initial, email, role, refresh, signOut, shown }: {
  initial: ProfileFormValues; email: string; role: string; refresh: () => Promise<void>; signOut: () => Promise<void>; shown?: string[];
}) {
  const has = (part: string) => !shown || shown.includes(part);
  const uid = useId();
  const [values, setValues] = useState<ProfileFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const patch = (p: Partial<ProfileFormValues>) => {
    setValues((v) => ({ ...v, ...p }));
    setMessage(null);
  };

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const check = validateProfileForm(values, "settings");
    setErrors(check.fields);
    if (!check.ok) {
      setMessage({ tone: "error", text: "Please fix the highlighted fields." });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: check.payload.name, profile: check.payload.profile }),
      });
      if (res.ok) {
        await refresh();
        setErrors({});
        setMessage({ tone: "ok", text: "Saved" });
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
      if (body.fields) setErrors(body.fields);
      setMessage({ tone: "error", text: body.error ?? `Could not save (HTTP ${res.status}).` });
    } catch {
      setMessage({ tone: "error", text: "Could not reach the server. Your changes are not saved." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`${uid}-title`} className="space-y-8">
      <div>
        <h2 id={`${uid}-title`} className="text-xl font-semibold">Settings</h2>
        <p className="text-sm text-slate-400">Change how your account and daily practice are set up.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 md:items-start">
      {has("appearance") && <AppearanceSection />}

      {has("account") && <div className="rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10">
        <h3 className="text-sm font-semibold text-slate-200">Account</h3>
        <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-[120px_1fr]">
          <dt className="text-slate-400">Email</dt><dd className="text-slate-200">{email}</dd>
          <dt className="text-slate-400">Role</dt><dd className="capitalize text-slate-200">{role}</dd>
        </dl>
      </div>}
      </div>

      {has("account") && <form onSubmit={save} noValidate className="space-y-6">
        <FormStatus message={message?.text ?? null} tone={message?.tone ?? "ok"} />
        <div className="space-y-1">
          <Field id={`${uid}-name`} label="Name" error={errors.name}>
            {(a) => <input {...a} autoComplete="name" className="field w-full" value={values.name} disabled={busy} onChange={(e) => patch({ name: e.target.value })} />}
          </Field>
          <p className="text-xs text-slate-400">{EXPLAIN.name}</p>
        </div>

        <ProfileFields values={values} errors={errors} onChange={patch} disabled={busy} />
        <Collapsible summary={<span className="text-sm font-medium text-slate-200">What these fields do</span>}>
        <ul className="space-y-1 text-xs text-slate-400">
          <li>Age band and study level: {EXPLAIN.ageBand}</li>
          <li>Goal: {EXPLAIN.goal}</li>
          <li>Daily minutes: {EXPLAIN.dailyMinutes}</li>
          <li>Time zone: {EXPLAIN.timezone}</li>
        </ul>
        </Collapsible>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" className="btn min-h-10 px-5" onClick={() => void signOut()}>Sign out</button>
          <SubmitButton busy={busy} label="Save" busyLabel="Saving…" className="min-h-10 px-5" />
        </div>
      </form>}

      <Inbox />
    </section>
  );
}
