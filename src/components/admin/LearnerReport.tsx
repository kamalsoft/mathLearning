"use client";

import { useEffect, useId, useState } from "react";
import type { AdminReport } from "@/lib/adminReport";
import { Field } from "@/components/auth/Field";
import { GROUP_MAX, parseGroup, requestJson, when } from "@/lib/adminView";

const pct = (x: number | null | undefined) => (x == null ? "n/a" : `${Math.round(x * 100)}%`);
const DECAY_TEXT = { idle_over_72h: "Not practised for over 72 hours", accuracy_below_85: "Rolling accuracy below 85%" } as const;

// One learner's report, with the group editor at the top.
export default function LearnerReport({ userId, onGroupSaved }: { userId: string; onGroupSaved: () => void }) {
  const [report, setReport] = useState<AdminReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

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

  return (
    <article aria-label={`Report for ${report.user.name}`} className="space-y-6 rounded-xl bg-[#131a26] p-5 ring-1 ring-white/10">
      <header className="space-y-1">
        <h3 className="text-lg font-semibold">{report.user.name}</h3>
        <p className="text-sm text-slate-400">{report.user.email} · Joined {when(report.user.createdAt)}</p>
      </header>

      <GroupEditor key={`${report.user.id}-${report.user.group ?? ""}`} userId={userId} group={report.user.group ?? null}
        onSaved={() => { setReloadKey((k) => k + 1); onGroupSaved(); }} />

      {report.progress ? (
        <section aria-labelledby={`${userId}-state`} className="space-y-2">
          <h4 id={`${userId}-state`} className="font-semibold text-slate-100">Progress</h4>
          <p className="text-sm text-slate-300">
            Active skill: {report.progress.activeSkill} · Unlocked: {report.progress.unlocked.length} · Zero-hint streak: {report.progress.zeroHintStreak} (best {report.progress.bestZeroHintStreak})
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <caption className="sr-only">Skill results</caption>
              <thead className="text-slate-400">
                <tr><th scope="col" className="p-1">Skill</th><th scope="col" className="p-1">Stage</th><th scope="col" className="p-1">Attempts</th><th scope="col" className="p-1">Accuracy</th><th scope="col" className="p-1">Status</th></tr>
              </thead>
              <tbody>
                {report.progress.skills.map((s) => (
                  <tr key={s.skill} className="border-t border-white/10 text-slate-200">
                    <td className="p-1">{s.label}</td><td className="p-1">{s.stage}</td><td className="p-1">{s.attempts}</td>
                    <td className="p-1">{pct(s.accuracy)}</td>
                    <td className="p-1">{s.mastered ? "Mastered" : s.unlocked ? "Open" : "Locked"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.progress.decayAlerts.length > 0 && (
            <div>
              <h5 className="text-sm font-semibold text-amber-200">Decay alerts</h5>
              <ul className="list-inside list-disc text-sm text-slate-300">
                {report.progress.decayAlerts.map((a) => <li key={`${a.skill}-${a.reason}`}>{a.skill}: {DECAY_TEXT[a.reason]}</li>)}
              </ul>
            </div>
          )}
        </section>
      ) : (
        <p className="text-sm text-slate-400">No practice recorded yet.</p>
      )}

      <section aria-label="Composite mastery index" className="space-y-1">
        <h4 className="font-semibold text-slate-100">Composite index</h4>
        {report.composite ? (
          <p className="text-sm text-slate-300">
            Score {Math.round(report.composite.score)} / 100 · Accuracy {pct(report.composite.parts.accuracy)} · Speed {pct(report.composite.parts.speed)} · Mod 9 {pct(report.composite.parts.mod9)} · Zero-hint streak {pct(report.composite.parts.streak)}
          </p>
        ) : <p className="text-sm text-slate-400">Not enough practice yet.</p>}
      </section>

      <section aria-labelledby={`${userId}-attempts`} className="space-y-2">
        <h4 id={`${userId}-attempts`} className="font-semibold text-slate-100">Quiz attempts</h4>
        {report.attempts.length === 0 ? <p className="text-sm text-slate-400">No quiz attempts yet.</p> : (
          <ul className="space-y-1 text-sm text-slate-300">
            {report.attempts.map((a) => (
              <li key={a.id}>
                {when(a.at)}: {a.items} items, accuracy {pct(a.accuracy)}, median {a.medianSec}s
                {a.deltaAccuracy != null && ` (accuracy change ${a.deltaAccuracy >= 0 ? "+" : ""}${Math.round(a.deltaAccuracy * 100)} pts)`}
                {a.errorTags.length > 0 && ` · errors: ${a.errorTags.join(", ")}`}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby={`${userId}-assign`} className="space-y-2">
        <h4 id={`${userId}-assign`} className="font-semibold text-slate-100">Assignment submissions</h4>
        {report.assignments.length === 0 ? <p className="text-sm text-slate-400">No assignments yet.</p> : (
          <ul className="space-y-1 text-sm text-slate-300">
            {report.assignments.map((a) => (
              <li key={a.id}>
                {a.title} (level {a.level}): {a.submissions.length === 0 ? "not submitted" : a.submissions.map((s) => `${s.score}/${s.total} (${s.status})`).join(", ")}
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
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
        <button type="submit" className="btn btn-primary min-h-10 px-4" disabled={busy}>Save group</button>
        <button type="button" className="btn min-h-10 px-4" disabled={busy} onClick={() => { setValue(""); void save(null); }}>Clear group</button>
      </div>
      <p aria-live="polite" className="text-sm text-emerald-300">{notice}</p>
    </form>
  );
}
