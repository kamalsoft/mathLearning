"use client";

import { useEffect, useId, useState, type KeyboardEvent } from "react";
import type { AdminReport } from "@/lib/adminReport";
import { Field } from "@/components/auth/Field";
import SectionOverride from "./SectionOverride";
import Toast from "./ui/Toast";
import StatusBadge from "./ui/StatusBadge";
import { GROUP_MAX, parseGroup, requestJson, when } from "@/lib/adminView";
import SubmitButton from "@/components/ui/SubmitButton";

const pct = (x: number | null | undefined) => (x == null ? "n/a" : `${Math.round(x * 100)}%`);
const CELL = "block px-2 py-1 md:table-cell md:p-2 before:block before:text-xs before:text-slate-400 before:content-[attr(data-label)] md:before:content-none";
const DECAY_TEXT = { idle_over_72h: "Not practised for over 72 hours", accuracy_below_85: "Rolling accuracy below 85%" } as const;

type Tab = "progress" | "errors" | "assignments" | "activity";
const TABS: { id: Tab; label: string }[] = [
  { id: "progress", label: "Progress" }, { id: "errors", label: "Errors" }, { id: "assignments", label: "Assignments" }, { id: "activity", label: "Activity" },
];
const NUM = "block px-2 py-1 text-right md:table-cell md:p-2 before:block before:text-xs before:text-slate-400 before:content-[attr(data-label)] md:before:content-none";

// One learner's report: summary row, group editor, then tabs so long reports stay scannable.
export default function LearnerReport({ userId, onGroupSaved }: { userId: string; onGroupSaved: () => void }) {
  const [report, setReport] = useState<AdminReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<Tab>("progress");
  const tabIds = useId();

  useEffect(() => {
    let live = true;
    void requestJson<AdminReport>(`/api/admin/users/${userId}/report`).then((r) => {
      if (!live) return;
      if (r.ok) { setReport(r.data); setError(null); } else setError(r.error);
    });
    return () => { live = false; };
  }, [userId, reloadKey]);

  if (error) return <p role="alert" className="text-rose-300">{error}</p>;
  if (!report) return <p className="text-slate-400" aria-live="polite">Loading report…</p>;

  // Accuracy: composite index when there is one, otherwise the mean of the skills with attempts.
  const skillAcc = (report.progress?.skills ?? []).filter((s) => s.accuracy != null);
  const accuracy = report.composite?.parts.accuracy ?? (skillAcc.length ? skillAcc.reduce((n, s) => n + (s.accuracy ?? 0), 0) / skillAcc.length : null);
  const errorCounts = countErrors(report.attempts.flatMap((a) => a.errorTags));
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const next = e.key === "ArrowRight" ? (i + 1) % TABS.length : e.key === "ArrowLeft" ? (i + TABS.length - 1) % TABS.length : null;
    if (next === null) return;
    e.preventDefault();
    setTab(TABS[next].id);
    document.getElementById(`${tabIds}-tab-${TABS[next].id}`)?.focus();
  };

  return (
    <article aria-label={`Report for ${report.user.name}`} className="min-w-0 space-y-6 rounded-xl bg-[#131a26] p-5 ring-1 ring-white/10">
      <header className="space-y-3">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold">{report.user.name}</h3>
          <p className="text-sm text-slate-400">{report.user.email} · Joined {when(report.user.createdAt)}</p>
        </div>
        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-white/5 p-3 text-sm md:grid-cols-4">
          <div><dt className="text-xs text-slate-400">Status</dt><dd><StatusBadge tone={report.user.status === "approved" ? "approved" : report.user.status === "rejected" || report.user.status === "disabled" ? "rejected" : "pending"}>{STATUS_TEXT[report.user.status]}</StatusBadge></dd></div>
          <div><dt className="text-xs text-slate-400">Accuracy</dt><dd className="tabular-nums text-slate-100">{pct(accuracy)}</dd></div>
          <div><dt className="text-xs text-slate-400">Practice time</dt><dd className="text-slate-400">Not tracked yet</dd></div>
          <div><dt className="text-xs text-slate-400">Last active</dt><dd className="text-slate-100">{when(report.user.lastSignInAt)}</dd></div>
        </dl>
      </header>

      <GroupEditor key={`${report.user.id}-${report.user.group ?? ""}`} userId={userId} group={report.user.group ?? null}
        onSaved={() => { setReloadKey((k) => k + 1); onGroupSaved(); }} />

      <SectionOverride userId={userId} />

      <div role="tablist" aria-label="Report sections" className="flex flex-wrap gap-1 border-b border-white/10">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`${tabIds}-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`${tabIds}-panel`}
            tabIndex={tab === t.id ? 0 : -1} onKeyDown={onTabKey} onClick={() => setTab(t.id)}
            className={`min-h-10 rounded-t-lg px-3 text-sm font-medium ${tab === t.id ? "bg-white/10 text-slate-100" : "text-slate-400 hover:text-slate-200"}`}>
            {t.label}
            {t.id === "errors" && errorCounts.length > 0 && <span className="ml-1.5 tabular-nums text-slate-400">{errorCounts.length}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${tabIds}-panel`} aria-labelledby={`${tabIds}-tab-${tab}`} className="min-w-0 space-y-6">
        {tab === "progress" && <ProgressSection report={report} />}
        {tab === "errors" && <ErrorsSection report={report} counts={errorCounts} />}
        {tab === "assignments" && <AssignmentsSection report={report} />}
        {tab === "activity" && <ActivitySection report={report} />}
      </div>
    </article>
  );
}

const STATUS_TEXT: Record<AdminReport["user"]["status"], string> = { approved: "Active", paused: "Paused", disabled: "Disabled", rejected: "Rejected", pending: "Pending" };

function countErrors(tags: string[]): [string, number][] {
  const m = new Map<string, number>();
  for (const t of tags) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function ProgressSection({ report }: { report: AdminReport }) {
  if (!report.progress) return <EmptyText>No practice recorded yet.</EmptyText>;
  const p = report.progress;
  return (
    <section aria-labelledby="report-progress" className="space-y-3">
      <h4 id="report-progress" className="font-semibold text-slate-100">Progress</h4>
      <p className="text-sm text-slate-300">
        Active skill: {p.activeSkill} · Unlocked: {p.unlocked.length} · Zero-hint streak: {p.zeroHintStreak} (best {p.bestZeroHintStreak})
      </p>
      <div className="max-h-96 overflow-auto rounded-lg ring-1 ring-white/10">
        <table className="w-full text-left text-sm md:min-w-[480px]">
          <caption className="sr-only">Skill results</caption>
          <thead className="sr-only sticky top-0 bg-[#0f1624] text-slate-400 md:not-sr-only md:table-header-group">
            <tr>
              <th scope="col" className="p-2">Skill</th><th scope="col" className="p-2 text-right">Stage</th><th scope="col" className="p-2 text-right">Attempts (count)</th>
              <th scope="col" className="p-2 text-right">Accuracy (%)</th><th scope="col" className="p-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {p.skills.map((s) => (
              <tr key={s.skill} className="block p-2 text-slate-200 md:table-row md:p-0">
                <td data-label="Skill" className={CELL}>{s.label}</td>
                <td data-label="Stage" className={NUM}>{s.stage}</td>
                <td data-label="Attempts (count)" className={NUM}>{s.attempts}</td>
                <td data-label="Accuracy (%)" className={NUM}>{pct(s.accuracy)}</td>
                <td data-label="Status" className={CELL}>
                  <StatusBadge tone={s.mastered ? "approved" : s.unlocked ? "demo" : "neutral"}>{s.mastered ? "Mastered" : s.unlocked ? "Open" : "Locked"}</StatusBadge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-slate-300">Composite index: {report.composite ? `${Math.round(report.composite.score)} / 100` : "Not enough practice yet."}</p>
      {p.decayAlerts.length > 0 && (
        <div>
          <h5 className="text-sm font-semibold text-amber-200">Decay alerts</h5>
          <ul className="list-inside list-disc text-sm text-slate-300">
            {p.decayAlerts.map((a) => <li key={`${a.skill}-${a.reason}`}>{a.skill}: {DECAY_TEXT[a.reason]}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}

function ErrorsSection({ report, counts }: { report: AdminReport; counts: [string, number][] }) {
  return (
    <section aria-labelledby="report-errors" className="space-y-3">
      <h4 id="report-errors" className="font-semibold text-slate-100">Errors</h4>
      {counts.length === 0 ? <EmptyText>No errors recorded in quiz attempts yet.</EmptyText> : (
        <div className="overflow-hidden rounded-lg ring-1 ring-white/10">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Error tags across quiz attempts</caption>
            <thead className="sr-only bg-[#0f1624] text-slate-400 md:not-sr-only md:table-header-group">
              <tr><th scope="col" className="p-2">Error tag</th><th scope="col" className="p-2 text-right">Count</th></tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {counts.map(([tag, n]) => (
                <tr key={tag} className="block p-2 text-slate-200 md:table-row md:p-0">
                  <td data-label="Error tag" className={CELL}><code className="text-slate-100">{tag}</code></td>
                  <td data-label="Count" className={NUM}>{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-slate-500">Counts come from the {report.attempts.length} quiz attempt{report.attempts.length === 1 ? "" : "s"} on record.</p>
    </section>
  );
}

function AssignmentsSection({ report }: { report: AdminReport }) {
  return (
    <section aria-labelledby="report-assign" className="space-y-3">
      <h4 id="report-assign" className="font-semibold text-slate-100">Assignment submissions</h4>
      {report.assignments.length === 0 ? <EmptyText>No assignments yet.</EmptyText> : (
        <ul className="divide-y divide-white/10 text-sm text-slate-300">
          {report.assignments.map((a) => (
            <li key={a.id} className="py-2">
              <span className="font-medium text-slate-100">{a.title}</span> <span className="text-slate-400">(level {a.level})</span>
              <div>{a.submissions.length === 0 ? "Not submitted" : a.submissions.map((s) => `${s.score}/${s.total} (${s.status})`).join(", ")}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ActivitySection({ report }: { report: AdminReport }) {
  return (
    <section aria-labelledby="report-activity" className="space-y-3">
      <h4 id="report-activity" className="font-semibold text-slate-100">Quiz attempts</h4>
      {report.attempts.length === 0 ? <EmptyText>No quiz attempts yet.</EmptyText> : (
        <div className="max-h-96 overflow-auto rounded-lg ring-1 ring-white/10">
          <table className="w-full text-left text-sm md:min-w-[560px]">
            <caption className="sr-only">Quiz attempts, newest first</caption>
            <thead className="sr-only sticky top-0 bg-[#0f1624] text-slate-400 md:not-sr-only md:table-header-group">
              <tr>
                <th scope="col" className="p-2">When</th><th scope="col" className="p-2 text-right">Items (count)</th><th scope="col" className="p-2 text-right">Accuracy (%)</th>
                <th scope="col" className="p-2 text-right">Median (sec)</th><th scope="col" className="p-2 text-right">Accuracy change (pts)</th><th scope="col" className="p-2">Errors</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {report.attempts.map((a) => (
                <tr key={a.id} className="block p-2 text-slate-200 md:table-row md:p-0">
                  <td data-label="When" className={CELL}>{when(a.at)}</td>
                  <td data-label="Items (count)" className={NUM}>{a.items}</td>
                  <td data-label="Accuracy (%)" className={NUM}>{pct(a.accuracy)}</td>
                  <td data-label="Median (sec)" className={NUM}>{a.medianSec}</td>
                  <td data-label="Accuracy change (pts)" className={NUM}>{a.deltaAccuracy == null ? "n/a" : `${a.deltaAccuracy >= 0 ? "+" : ""}${Math.round(a.deltaAccuracy * 100)}`}</td>
                  <td data-label="Errors" className={CELL}>{a.errorTags.length ? a.errorTags.join(", ") : "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function EmptyText({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-white/15 px-4 py-6 text-center text-sm text-slate-400">{children}</p>;
}

// Group name for this learner: up to 40 characters, or cleared.
function GroupEditor({ userId, group, onSaved }: { userId: string; group: string | null; onSaved: () => void }) {
  const uid = useId();
  const [value, setValue] = useState(group ?? "");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(next: string | null) {
    const parsed = parseGroup(next ?? "");
    if (!parsed.ok) { setError(parsed.error); return; }
    setBusy(true);
    setError(null);
    const r = await requestJson(`/api/admin/users/${userId}`, { method: "PATCH", body: JSON.stringify({ group: parsed.value }) });
    setBusy(false);
    if (!r.ok) { setError(r.error); setNotice(""); return; }
    setValue(parsed.value ?? "");
    setNotice(parsed.value ? `Group saved as "${parsed.value}".` : "Group cleared.");
    onSaved();
  }

  return (
    <form className="space-y-2" aria-labelledby={`${uid}-title`} onSubmit={(e) => { e.preventDefault(); void save(value); }}>
      <h4 id={`${uid}-title`} className="font-semibold text-slate-100">Group</h4>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <Field id={`${uid}-group`} label="Group name" hint={`Up to ${GROUP_MAX} characters. Leave empty to clear the group.`} error={error ?? undefined}>
            {(a) => <input {...a} className="field w-full" value={value} disabled={busy} onChange={(e) => { setValue(e.target.value); setError(null); }} />}
          </Field>
        </div>
        <SubmitButton busy={busy} label="Save group" busyLabel="Saving…" className="min-h-10 px-4" />
        <button type="button" className="btn min-h-10 px-4" disabled={busy} onClick={() => { setValue(""); void save(null); }}>Clear group</button>
      </div>
      <Toast message={notice || null} tone="ok" onDismiss={() => setNotice("")} />
    </form>
  );
}
