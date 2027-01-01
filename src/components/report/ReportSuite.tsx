"use client";

import { useEffect, useState } from "react";
import type { ErrorTag } from "@/core/types";
import { useStudio } from "../StudioProvider";
import { compositeIndex, WEIGHTS, type AttemptSummary } from "@/lib/reportScoring";
import { SKILL_LABEL, SKILL_ORDER, SKILL_STAGE, isMastered, rollingAccuracy } from "@/lib/skills";
import { decayAlerts, weekOf } from "@/lib/state";
import { buildSnapshot, snapshotMarkdown } from "@/lib/exportReport";
import { ERROR_GUIDE } from "@/content/learn";
import Capstone, { download } from "./Capstone";
import ErrorModal from "./ErrorModal";
import Worksheet from "./Worksheet";
import AssignmentTracking from "./AssignmentTracking";
import BannerStack from "../progress/BannerStack";
import BadgesPanel from "../progress/BadgesPanel";
import ProgressChart from "./ProgressChart";
import { StageMap } from "./StageMap";
import { weeklySeries } from "@/lib/progressSeries";
import { Bento } from "@/components/ui/Bento";
import Collapsible from "@/components/ui/Collapsible";

// shown: demo visitors only; the parts the admin ticked. Undefined = every part.
export default function ReportSuite({ shown }: { shown?: string[] } = {}) {
  const { state } = useStudio();
  const has = (part: string) => !shown || shown.includes(part);
  const [attempts, setAttempts] = useState<AttemptSummary[]>([]);
  const [openTag, setOpenTag] = useState<ErrorTag | null>(null);

  useEffect(() => {
    fetch("/api/report").then((r) => (r.ok ? r.json() : { attempts: [] })).then((f) => setAttempts(f.attempts ?? [])).catch(() => setAttempts([]));
  }, []);

  if (!state) return <p className="text-slate-400">Loading your report…</p>;
  const now = new Date();
  const idx = compositeIndex(state);
  const alerts = decayAlerts(state, now);
  const week = weekOf(state, now);
  const snap = buildSnapshot(state, attempts, now);

  const firstRun = SKILL_ORDER.every((s) => (state.skills[s]?.attempts ?? 0) === 0);
  // BUG-006: no practice yet means no metrics at all, only the empty state. Demo accounts are seeded with attempts.
  if (firstRun && attempts.length === 0) {
    return (
      <section className="rounded-2xl bg-[#131a26] p-6 text-center ring-1 ring-white/10" aria-labelledby="report-empty-title">
        <h2 id="report-empty-title" className="text-lg font-semibold">No progress yet</h2>
        <p className="mt-2 text-sm text-slate-400">Start a drill to see your report.</p>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      <BannerStack />
      {/* Gated by the "index" demo item: the stage map is an overview, shown with the composite index. */}
      {has("index") && <StageMap level={Math.max(1, ...state.unlocked.map((s) => SKILL_STAGE[s]))} skills={state.skills} />}
      {has("index") && <BadgesPanel />}
      {has("index") && <Bento>
        <div className="md:col-span-2 rounded-2xl bg-[#131a26] p-6 text-center ring-1 ring-white/10">
          <p className="text-xs uppercase tracking-wide text-slate-400">Composite mastery index</p>
          <p className="mt-2 font-mono text-6xl text-sky-200">{idx.score}</p>
          <p className="text-xs text-slate-400">out of 100 · week {week}</p>
        </div>
        <div className="md:col-span-4 space-y-3 rounded-2xl bg-[#131a26] p-6 ring-1 ring-white/10">
          {([
            ["Accuracy", WEIGHTS.accuracy, idx.parts.accuracy],
            ["Speed percentile", WEIGHTS.speed, idx.parts.speed],
            ["mod-9 discipline", WEIGHTS.mod9, idx.parts.mod9],
            ["Zero-hint streak", WEIGHTS.streak, idx.parts.streak],
          ] as const).map(([label, w, v]) => (
            <div key={label}>
              <div className="flex justify-between text-sm"><span>{label}</span><span className="text-slate-400">{Math.round(w * 100)}% · {Math.round(v * 100)}%</span></div>
              <div className="mt-1 h-2 rounded-full bg-white/10"><div className="h-2 rounded-full bg-sky-400" style={{ width: `${Math.round(v * 100)}%` }} /></div>
            </div>
          ))}
          <p className="pt-2 text-xs text-slate-400">Best zero-hint streak: {state.bestZeroHintStreak}. Speed compares your recent drills with your own history.</p>
        </div>
      </Bento>}

      {has("skills") && <section className="space-y-3" aria-label="Skill mastery">
        <h2 className="text-lg font-semibold">Skill mastery</h2>
        <div className="overflow-x-auto rounded-xl ring-1 ring-white/10">
          <table className="w-full text-sm">
            <thead className="bg-white/5 text-left text-slate-400">
              <tr><th className="px-3 py-2">Skill</th><th className="px-3 py-2">Stage</th><th className="px-3 py-2">Attempts</th><th className="px-3 py-2">Rolling</th><th className="px-3 py-2">Box</th><th className="px-3 py-2">mod-9 checks</th><th className="px-3 py-2">Status</th></tr>
            </thead>
            <tbody>
              {SKILL_ORDER.map((s) => {
                const p = state.skills[s];
                const unlocked = state.unlocked.includes(s);
                const acc = rollingAccuracy(p);
                return (
                  <tr key={s} className="border-t border-white/5">
                    <td className="px-3 py-2">{SKILL_LABEL[s]}</td>
                    <td className="px-3 py-2">{SKILL_STAGE[s]}</td>
                    <td className="px-3 py-2 font-mono">{p?.attempts ?? 0}</td>
                    <td className="px-3 py-2 font-mono">{acc === null ? "—" : `${Math.round(acc * 100)}%`}</td>
                    <td className="px-3 py-2 font-mono">{p?.box ?? "—"}</td>
                    <td className="px-3 py-2 font-mono">{p?.mod9Checks ?? 0}</td>
                    <td className={`px-3 py-2 ${isMastered(p) ? "text-emerald-300" : unlocked ? "text-slate-300" : "text-slate-400"}`}>{isMastered(p) ? "mastered" : unlocked ? "learning" : "locked"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>}

      {has("errors") && <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3" aria-label="Error heatmap">
          <h2 className="text-lg font-semibold">Error heatmap</h2>
          <p className="text-sm text-slate-400">Click a tag to open its micro-diagram and a 3-item targeted quiz.</p>
          <div className="grid gap-2">
            {ERROR_GUIDE.map((g) => {
              const n = state.openErrorTags[g.tag] ?? 0;
              const heat = Math.min(1, n / 5);
              return (
                <button key={g.tag} type="button" onClick={() => setOpenTag(g.tag)}
                  className="flex min-h-10 items-center justify-between gap-3 rounded-lg px-4 py-3 text-left ring-1 ring-white/10 transition hover:ring-sky-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  style={{ background: `rgba(248, 113, 113, ${0.05 + heat * 0.35})` }}>
                  <span className="font-mono text-sm">{g.tag}</span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-sm text-slate-200">{n}</span>
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 text-sky-300" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3" aria-label="Decay alerts">
          <h2 className="text-lg font-semibold">Regression & decay alerts</h2>
          {alerts.length === 0 ? (
            <p className="text-sm text-slate-400">No alerts. Every unlocked skill is current and above 85%.</p>
          ) : (
            <ul className="space-y-2">
              {alerts.map((a) => (
                <li key={a.skill} className="rounded-lg bg-amber-500/5 p-3 text-sm ring-1 ring-amber-400/30">
                  <strong>{SKILL_LABEL[a.skill]}</strong>: {a.reason === "idle_over_72h" ? "not practised for over 72 hours" : "rolling accuracy below 85%"}. Re-queued in Practice.
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>}

      <Capstone week={week} />

      <Worksheet />

      <ProgressChart series={weeklySeries(attempts)} />

      {has("assignments") && <AssignmentTracking />}

      {has("history") && <Collapsible summary={<h2 className="text-lg font-semibold">Attempt history</h2>} count={attempts.length}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button type="button" className="btn" onClick={() => download("report-snapshot.json", JSON.stringify(snap, null, 2), "application/json")}>Export snapshot JSON</button>
            <button type="button" className="btn" onClick={() => download("report-snapshot.md", snapshotMarkdown(snap), "text/markdown")}>Export snapshot Markdown</button>
          </div>
        </div>
        {attempts.length === 0 ? <p className="text-sm text-slate-400">No capstone attempts yet.</p> : (
          <div className="overflow-x-auto rounded-xl ring-1 ring-white/10">
            <table className="w-full text-sm">
              <thead className="bg-white/5 text-left text-slate-400">
                <tr><th className="px-3 py-2">When</th><th className="px-3 py-2">Items</th><th className="px-3 py-2">Accuracy</th><th className="px-3 py-2">Median s</th><th className="px-3 py-2">Δ accuracy</th><th className="px-3 py-2">Δ median s</th><th className="px-3 py-2">Resolved tags</th></tr>
              </thead>
              <tbody>
                {[...attempts].reverse().map((a) => (
                  <tr key={a.id} className="border-t border-white/5 font-mono">
                    <td className="px-3 py-2">{a.at.slice(0, 16).replace("T", " ")}</td>
                    <td className="px-3 py-2">{a.items}</td>
                    <td className="px-3 py-2">{Math.round(a.accuracy * 100)}%</td>
                    <td className="px-3 py-2">{a.medianSec}</td>
                    <td className="px-3 py-2">{a.deltaAccuracy === null ? "—" : `${a.deltaAccuracy >= 0 ? "+" : ""}${Math.round(a.deltaAccuracy * 100)}`}</td>
                    <td className="px-3 py-2">{a.deltaMedianSec === null ? "—" : `${a.deltaMedianSec >= 0 ? "+" : ""}${a.deltaMedianSec}`}</td>
                    <td className="px-3 py-2 text-slate-300">{a.resolvedErrorTags.join(", ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Collapsible>}

      {openTag && <ErrorModal tag={openTag} onClose={() => setOpenTag(null)} />}
    </div>
  );
}
