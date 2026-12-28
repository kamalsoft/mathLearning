"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { requestJson } from "@/lib/adminView";
import { AUDIENCES, MAX_DELAY_MINUTES, TRIGGERS } from "@/lib/leads";
import type { RuleAudience, RuleRecord, RuleTrigger } from "@/lib/db/repositories/notifications";
import PageHeader from "./ui/PageHeader";
import EmptyState from "./ui/EmptyState";
import StatusBadge from "./ui/StatusBadge";
import LoadingState from "./ui/LoadingState";
import Toast from "./ui/Toast";

const AUDIENCE_WORDS: Record<RuleAudience, string> = {
  demo_leads: "Demo visitors who left their details",
  registered: "Registered learners",
  all_leads: "Everyone: demo visitors and registered learners",
};
const TRIGGER_WORDS: Record<RuleTrigger, string> = {
  lead_created: "When a demo visitor signs up",
  manual: "Sent when an admin runs automations",
};

// Delay in plain words: "immediately", "2 hours after sign-up", "1 day after sign-up".
export function delayWords(minutes: number): string {
  if (minutes === 0) return "immediately";
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} after sign-up`;
  if (minutes % 1440 === 0) return plural(minutes / 1440, "day");
  if (minutes % 60 === 0) return plural(minutes / 60, "hour");
  return plural(minutes, "minute");
}

interface Draft { name: string; trigger: RuleTrigger; audience: RuleAudience; delayMinutes: string; title: string; body: string }
const EMPTY: Draft = { name: "", trigger: "lead_created", audience: "demo_leads", delayMinutes: "0", title: "", body: "" };
const toDraft = (r: RuleRecord): Draft => ({ name: r.name, trigger: r.trigger, audience: r.audience, delayMinutes: String(r.delayMinutes), title: r.title, body: r.body });

export default function AutomationsView() {
  const uid = useId();
  const [rules, setRules] = useState<RuleRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null); // rule id, "new", or closed
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    void requestJson<{ rules: RuleRecord[] }>("/api/admin/automations").then((r) => {
      if (r.ok) setRules(r.data.rules);
      else setLoadError(r.error);
    });
  }, []);

  function open(target: string | "new", rule?: RuleRecord) {
    setMessage(null);
    setErrors({});
    setEditing(target);
    setDraft(rule ? toDraft(rule) : EMPTY);
  }

  async function toggle(rule: RuleRecord) {
    setMessage(null);
    const r = await requestJson<{ rule: RuleRecord }>(`/api/admin/automations/${rule.id}`, { method: "PATCH", body: JSON.stringify({ enabled: !rule.enabled }) });
    if (r.ok) {
      setRules((list) => list && list.map((x) => (x.id === rule.id ? r.data.rule : x)));
      setMessage({ tone: "ok", text: `${rule.name} is now ${rule.enabled ? "paused" : "enabled"}.` });
    } else {
      setMessage({ tone: "error", text: r.error });
    }
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const isNew = editing === "new";
    const payload = { ...draft, delayMinutes: Number(draft.delayMinutes), enabled: isNew ? true : undefined };
    const r = isNew
      ? await requestJson<{ rule: RuleRecord }>("/api/admin/automations", { method: "POST", body: JSON.stringify(payload) })
      : await requestJson<{ rule: RuleRecord }>(`/api/admin/automations/${editing}`, { method: "PATCH", body: JSON.stringify(payload) });
    setBusy(false);
    if (r.ok) {
      const saved = r.data.rule;
      setRules((list) => isNew ? [...(list ?? []), saved] : (list ?? []).map((x) => (x.id === saved.id ? saved : x)));
      setEditing(null);
      setMessage({ tone: "ok", text: isNew ? `Created “${saved.name}”.` : `Saved “${saved.name}”.` });
    } else {
      setErrors(r.fields ?? {});
      setMessage({ tone: "error", text: r.error });
    }
  }

  const field = (key: keyof Draft) => ({
    id: `${uid}-${key}`,
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${uid}-${key}-err` : undefined,
  });
  const ErrorText = ({ k }: { k: string }) => errors[k] ? <p id={`${uid}-${k}-err`} className="text-xs text-rose-300">{errors[k]}</p> : null;

  if (loadError) return <p role="alert" className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-200 ring-1 ring-rose-400/30">{loadError}</p>;
  if (!rules) return <LoadingState label="Loading automation rules…" />;

  const previewDelay = delayWords(Number(draft.delayMinutes) || 0);

  return (
    <div className="space-y-6 pb-24">
      <PageHeader title="Automations" description="Rules send a message to a group of people at a set time. Paused rules are kept but do nothing."
        actions={editing === null && <button type="button" onClick={() => open("new")} className="min-h-10 rounded-lg bg-sky-500 px-4 text-sm font-medium text-slate-950 hover:bg-sky-400 [outline-offset:2px] focus-visible:[outline:2px_solid_var(--focus)]">Create rule</button>} />

      <Toast message={message?.text ?? null} tone={message?.tone ?? "ok"} onDismiss={() => setMessage(null)} />

      {editing !== null && (
        <form onSubmit={save} noValidate aria-labelledby={`${uid}-form-title`} className="grid gap-6 rounded-2xl bg-[#131a26] p-5 ring-1 ring-white/10 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <div className="space-y-4">
            <h4 id={`${uid}-form-title`} className="font-semibold text-slate-100">{editing === "new" ? "New rule" : "Edit rule"}</h4>
            <div className="space-y-1">
              <label htmlFor={field("name").id} className="text-sm text-slate-200">Rule name</label>
              <input {...field("name")} className="field w-full" value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              <ErrorText k="name" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor={field("trigger").id} className="text-sm text-slate-200">When it starts</label>
                <select {...field("trigger")} className="field min-h-10 w-full" value={draft.trigger} onChange={(e) => setDraft({ ...draft, trigger: e.target.value as RuleTrigger })}>
                  {TRIGGERS.map((t) => <option key={t} value={t}>{TRIGGER_WORDS[t]}</option>)}
                </select>
                <ErrorText k="trigger" />
              </div>
              <div className="space-y-1">
                <label htmlFor={field("audience").id} className="text-sm text-slate-200">Who receives it</label>
                <select {...field("audience")} className="field min-h-10 w-full" value={draft.audience} onChange={(e) => setDraft({ ...draft, audience: e.target.value as RuleAudience })}>
                  {AUDIENCES.map((a) => <option key={a} value={a}>{AUDIENCE_WORDS[a]}</option>)}
                </select>
                <ErrorText k="audience" />
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor={field("delayMinutes").id} className="text-sm text-slate-200">Delay in minutes (0 = immediately)</label>
              <input {...field("delayMinutes")} type="number" inputMode="numeric" min={0} max={MAX_DELAY_MINUTES} step={1} className="field min-h-10 w-full" value={draft.delayMinutes} onChange={(e) => setDraft({ ...draft, delayMinutes: e.target.value })} />
              <p className="text-xs text-slate-400">Up to one week ({MAX_DELAY_MINUTES} minutes).</p>
              <ErrorText k="delayMinutes" />
            </div>
            <div className="space-y-1">
              <label htmlFor={field("title").id} className="text-sm text-slate-200">Message title</label>
              <input {...field("title")} className="field w-full" value={draft.title} maxLength={120} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <ErrorText k="title" />
            </div>
            <div className="space-y-1">
              <label htmlFor={field("body").id} className="text-sm text-slate-200">Message body</label>
              <textarea {...field("body")} rows={5} maxLength={1000} className="field w-full" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
              <ErrorText k="body" />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy} className="min-h-10 rounded-lg bg-sky-500 px-4 text-sm font-medium text-slate-950 hover:bg-sky-400 disabled:opacity-50 [outline-offset:2px] focus-visible:[outline:2px_solid_var(--focus)]">{busy ? "Saving…" : "Save rule"}</button>
              <button type="button" onClick={() => setEditing(null)} className="min-h-10 rounded-lg px-4 text-sm text-slate-300 ring-1 ring-white/15 hover:text-slate-100 [outline-offset:2px] focus-visible:[outline:2px_solid_var(--focus)]">Cancel</button>
            </div>
          </div>

          <aside aria-labelledby={`${uid}-preview`} className="space-y-3 rounded-xl bg-[#0f1624] p-4 ring-1 ring-white/10 lg:self-start">
            <h4 id={`${uid}-preview`} className="text-sm font-semibold text-slate-200">Live preview</h4>
            <p className="text-xs text-slate-400">{AUDIENCE_WORDS[draft.audience]}. {TRIGGER_WORDS[draft.trigger]}, {previewDelay}.</p>
            <div className="rounded-lg bg-[#131a26] p-3 ring-1 ring-white/10">
              <p className="font-medium text-slate-100">{draft.title.trim() || "Your message title"}</p>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-300">{draft.body.trim() || "Your message body appears here."}</p>
            </div>
          </aside>
        </form>
      )}

      {rules.length === 0 && editing === null && (
        <EmptyState title="No automation rules yet" hint={<>Choose <strong>Create rule</strong> to send your first message to new demo visitors or learners.</>} />
      )}

      {rules.length > 0 && (
        <ul className="grid gap-3" aria-label="Automation rules">
          {rules.map((rule) => {
            const nameId = `${uid}-${rule.id}-name`;
            return (
              <li key={rule.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#131a26] p-4 ring-1 ring-white/10">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 id={nameId} className="font-semibold text-slate-100">{rule.name}</h4>
                    <StatusBadge tone={rule.enabled ? "approved" : "neutral"}>{rule.enabled ? "Enabled" : "Paused"}</StatusBadge>
                  </div>
                  <p className="text-sm text-slate-300">{AUDIENCE_WORDS[rule.audience]}</p>
                  <p className="text-xs text-slate-400">{TRIGGER_WORDS[rule.trigger]}, {delayWords(rule.delayMinutes)}.</p>
                </div>
                <div className="flex items-center gap-3">
                  <button type="button" role="switch" aria-checked={rule.enabled} aria-labelledby={nameId} onClick={() => void toggle(rule)}
                    className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full [outline-offset:2px] focus-visible:[outline:2px_solid_var(--focus)]">
                    <span aria-hidden="true" className={`inline-flex h-7 w-12 items-center rounded-full ring-1 ring-white/10 transition-colors motion-reduce:transition-none ${rule.enabled ? "bg-sky-500" : "bg-slate-600"}`}>
                      <span className={`inline-block size-5 transform rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${rule.enabled ? "translate-x-6" : "translate-x-1"}`} />
                    </span>
                  </button>
                  <button type="button" onClick={() => open(rule.id, rule)} aria-label={`Edit ${rule.name}`}
                    className="min-h-10 rounded-lg px-3 text-sm font-medium text-sky-300 hover:text-sky-200 [outline-offset:2px] focus-visible:[outline:2px_solid_var(--focus)]">Edit</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
