"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Field } from "@/components/auth/Field";
import { BODY_MAX, TITLE_MAX, requestJson, validateMessageDraft, when, type AdminUser, type MessageDraft } from "@/lib/adminView";
import PageHeader from "./ui/PageHeader";
import StatCard, { StatGrid } from "./ui/StatCard";
import StatusBadge from "./ui/StatusBadge";
import EmptyState from "./ui/EmptyState";
import Toast from "./ui/Toast";
import SubmitButton from "@/components/ui/SubmitButton";
import Collapsible from "@/components/ui/Collapsible";

interface SentMessage {
  id: string; createdAt: string; title: string; body: string;
  audience: "all" | "group" | "user"; group?: string; userId?: string; readBy: string[];
}

const EMPTY: MessageDraft = { title: "", body: "", audience: "all", group: "", userId: "" };
const AUDIENCE_LABEL = { all: "All learners", group: "Group", user: "One learner" } as const;

// Compose to everyone, a group or one learner. Sent messages below show how many learners have read them.
export default function MessagesView() {
  const uid = useId();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [sent, setSent] = useState<SentMessage[] | null>(null);
  const [draft, setDraft] = useState<MessageDraft>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const learners = users.filter((u) => u.role === "learner");
  const groups = [...new Set(learners.map((u) => u.group).filter((g): g is string => !!g))].sort();

  async function loadAll() {
    const [u, m] = await Promise.all([
      requestJson<{ users: AdminUser[] }>("/api/admin/users"),
      requestJson<{ messages: SentMessage[] }>("/api/admin/messages"),
    ]);
    if (u.ok) setUsers(u.data.users);
    if (m.ok) setSent(m.data.messages);
    const failed = !u.ok ? u : !m.ok ? m : null;
    if (failed) setMessage({ tone: "error", text: failed.error });
  }

  useEffect(() => { void loadAll(); }, []);

  const patch = (p: Partial<MessageDraft>) => { setDraft((d) => ({ ...d, ...p })); setErrors({}); setMessage(null); };
  const recipientName = (m: SentMessage) => m.audience === "all" ? "All learners"
    : m.audience === "group" ? `Group: ${m.group}`
    : `Learner: ${users.find((u) => u.id === m.userId)?.name ?? "removed account"}`;

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const check = validateMessageDraft(draft);
    setErrors(check);
    if (Object.keys(check).length > 0) { setMessage({ tone: "error", text: "Fix the highlighted fields before sending." }); return; }
    const payload = {
      title: draft.title.trim(), body: draft.body, audience: draft.audience,
      ...(draft.audience === "group" ? { group: draft.group } : {}),
      ...(draft.audience === "user" ? { userId: draft.userId } : {}),
    };
    setBusy(true);
    const r = await requestJson("/api/admin/messages", { method: "POST", body: JSON.stringify(payload) });
    setBusy(false);
    if (!r.ok) { setErrors(r.fields ?? {}); setMessage({ tone: "error", text: r.error }); return; }
    setDraft(EMPTY);
    setMessage({ tone: "ok", text: "Message sent." });
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Messages" description="Send a note to everyone, a group or one learner. Sent messages show how many have read them." />
      <StatGrid>
        <StatCard label="Sent" value={sent?.length ?? "…"} />
        <StatCard label="Learners" value={learners.length} />
        <StatCard label="Groups" value={groups.length} />
      </StatGrid>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
        <Collapsible summary={<span className="text-sm font-semibold text-slate-200">Write a message</span>}>
<form onSubmit={send} noValidate className="space-y-5" aria-labelledby={`${uid}-compose`}>
          <h4 id={`${uid}-compose`} className="font-semibold text-slate-100">Compose a message</h4>
          <Field id={`${uid}-title`} label="Title" error={errors.title} hint={`${draft.title.length} of ${TITLE_MAX} characters`}>
            {(a) => <input {...a} className="field w-full" value={draft.title} disabled={busy} onChange={(e) => patch({ title: e.target.value })} />}
          </Field>
          <Field id={`${uid}-body`} label="Message" error={errors.body} hint={`${draft.body.length} of ${BODY_MAX} characters`}>
            {(a) => <textarea {...a} rows={5} className="field w-full" value={draft.body} disabled={busy} onChange={(e) => patch({ body: e.target.value })} />}
          </Field>
          <fieldset className="space-y-2">
            <legend className="text-sm text-slate-200">Send to</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(["all", "group", "user"] as const).map((aud) => (
                <label key={aud} className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ${draft.audience === aud ? "bg-sky-500/10 text-slate-100 ring-sky-400/40" : "text-slate-300 ring-white/10 hover:text-slate-100"}`}>
                  <input type="radio" name={`${uid}-audience`} value={aud} checked={draft.audience === aud} disabled={busy}
                    onChange={() => patch({ audience: aud })} />
                  {AUDIENCE_LABEL[aud]}
                </label>
              ))}
            </div>
          </fieldset>
          {draft.audience === "group" && (
            <Field id={`${uid}-group`} label="Group" error={errors.group}>
              {(a) => (
                <select {...a} className="field min-h-10 w-full" value={draft.group} disabled={busy || groups.length === 0} onChange={(e) => patch({ group: e.target.value })}>
                  <option value="">{groups.length ? "Choose a group" : "No groups yet"}</option>
                  {groups.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              )}
            </Field>
          )}
          {draft.audience === "user" && (
            <Field id={`${uid}-user`} label="Learner" error={errors.userId}>
              {(a) => (
                <select {...a} className="field min-h-10 w-full" value={draft.userId} disabled={busy} onChange={(e) => patch({ userId: e.target.value })}>
                  <option value="">Choose a learner</option>
                  {learners.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
                </select>
              )}
            </Field>
          )}
          <div className="flex justify-end">
            <SubmitButton busy={busy} label="Send message" busyLabel="Sending…" className="min-h-10 px-5" />
          </div>
        </form>
</Collapsible>

        <section aria-labelledby={`${uid}-sent`} className="space-y-3">
          <h4 id={`${uid}-sent`} className="font-semibold text-slate-100">Sent messages</h4>
          {sent === null ? <p className="text-slate-400">Loading…</p> : sent.length === 0 ? <EmptyState title="No messages sent yet." hint="Messages you send appear here." /> : (
            <ul className="space-y-2">
              {sent.map((m) => (
                <li key={m.id} className="card p-5 space-y-1 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-slate-100">{m.title}</p>
                    <StatusBadge tone="neutral">{AUDIENCE_LABEL[m.audience]}</StatusBadge>
                  </div>
                  <p className="text-slate-300">{recipientName(m)} · {when(m.createdAt)}</p>
                  <p className="text-slate-400">Read by {m.readBy.length} {m.readBy.length === 1 ? "learner" : "learners"}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <Toast message={message?.text ?? null} tone={message?.tone ?? "ok"} onDismiss={() => setMessage(null)} />
    </div>
  );
}
