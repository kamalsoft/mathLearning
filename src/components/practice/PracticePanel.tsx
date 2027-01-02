"use client";

import { useState } from "react";
import { useStudio } from "../StudioProvider";
import DrillRunner from "../DrillRunner";
import { SKILL_LABEL, SKILL_ORDER, SKILL_STAGE, MASTERY_WINDOW, MASTERY_THRESHOLD, rollingAccuracy, isMastered, type SkillId } from "@/lib/skills";
import { decayAlerts, stuckSkills, weekOf } from "@/lib/state";
import { dailyPlan } from "@/lib/dailyPlan";
import DailyPlan from "./DailyPlan";
import BannerStack from "../progress/BannerStack";
import Sprint from "./Sprint";
import Collapsible from "../ui/Collapsible";
import { selectNext } from "@/lib/session";
import { mulberry32 } from "@/lib/drillGen";
import type { DrillSpec, LearnerState } from "@/core/types";

interface Item { id: number; skill: SkillId; spec: DrillSpec; reason: string }

// Demo view of the learner state: only the allowed unlocked skills, and an active skill that is one of them.
function restrictToSkills(state: LearnerState, allowed: SkillId[]): LearnerState {
  const unlocked = state.unlocked.filter((s) => allowed.includes(s));
  const activeSkill = unlocked.includes(state.activeSkill) ? state.activeSkill : (unlocked[0] ?? state.activeSkill);
  return { ...state, unlocked, activeSkill };
}

// allowedSkills: demo visitors only; the skills the admin ticked. Undefined = every skill.
export default function PracticePanel({ onOpenLearn, allowedSkills }: { onOpenLearn: () => void; allowedSkills?: SkillId[] }) {
  const { state: fullState, answer, setActiveSkill, kernel, path, practiceLimit } = useStudio();
  const state = fullState && allowedSkills ? restrictToSkills(fullState, allowedSkills) : fullState;
  const [item, setItem] = useState<Item | null>(null);
  const [counter, setCounter] = useState(0);
  if (!state) return <p className="text-slate-400">Loading your progress…</p>;
  if (allowedSkills && state.unlocked.length === 0) return <p className="text-slate-400">None of the skills the administrator opened for the demo are unlocked yet.</p>;

  const now = new Date();
  const week = weekOf(state, now);
  const alerts = decayAlerts(state, now);
  const active = state.activeSkill;
  const p = state.skills[active];
  const acc = rollingAccuracy(p);
  const results = p?.last20 ?? [];
  const mod9Required = SKILL_STAGE[active] >= 2 || week >= 3;
  const stuck = stuckSkills(state);
  const plan = dailyPlan(state, now);

  const next = () => {
    const picked = selectNext(state, new Date(), mulberry32(Date.now() & 0xffffffff), path);
    const spec = kernel.run("onDrillGenerate", picked.spec);
    setCounter((c) => c + 1);
    setItem({ id: Date.now() + counter, skill: picked.skill, spec, reason: picked.reason });
  };

  const itemMod9 = item ? (SKILL_STAGE[item.skill] >= 2 || week >= 3) : false;

  return (
    <div className="space-y-6">
    <BannerStack />
    <DailyPlan plan={plan} onStart={next} />
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <section className="space-y-4 lg:col-start-2 lg:row-start-1" aria-label="Practice item">
        {practiceLimit ? (
          <div className="rounded-xl border border-amber-400/40 p-8 text-center">
            <p role="alert" className="text-amber-200">{practiceLimit}</p>
          </div>
        ) : !item ? (
          <div className="rounded-xl border border-dashed border-white/15 p-5 text-center sm:p-8">
            <p className="text-slate-300">Ready when you are.</p>
            <p className="mt-1 text-sm text-slate-400">A drill is one problem: answer it, get it graded, and your progress updates straight away.</p>
            <button type="button" className="btn btn-primary mt-4 min-h-10" onClick={next}>Start a drill</button>
          </div>
        ) : (
          <>
            <p className="text-xs text-slate-400">{SKILL_LABEL[item.skill]} · {item.reason}</p>
            <DrillRunner
              key={item.id}
              spec={item.spec}
              mod9Required={itemMod9}
              allowHints
              onAnswer={(a) => {
                const r = answer({ spec: item.spec, submitted: a.submitted, hintsUsed: a.hintsUsed, latencyMs: a.latencyMs, mod9Confirmed: a.mod9Confirmed });
                return r ? { grade: r.grade, remediation: r.remediation } : null;
              }}
              onNext={next}
            />
          </>
        )}
      </section>
      <aside className="space-y-4 lg:col-start-1 lg:row-start-1">
        <div className="card p-5">
          <p className="text-xs uppercase tracking-wide text-slate-400">Active skill</p>
          <select className="field mt-2 min-h-10 w-full"value={active} onChange={(e) => setActiveSkill(e.target.value as SkillId)} aria-label="Active skill">
            {state.unlocked.map((s) => <option key={s} value={s}>{SKILL_LABEL[s]} · Stage {SKILL_STAGE[s]}</option>)}
          </select>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm lg:block lg:space-y-1">
            <div className="flex justify-between"><dt className="text-slate-400">Stage</dt><dd>{SKILL_STAGE[active]}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">Week</dt><dd>{week}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">mod-9 check</dt><dd>{mod9Required ? "required" : "optional"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">Leitner box</dt><dd>{p?.box ?? 1} / 5</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">Rolling accuracy</dt><dd>{acc === null ? "—" : `${Math.round(acc * 100)}%`}</dd></div>
          </dl>
          <div className="mt-3" aria-label="Last 20 results">
            <div className="flex flex-wrap gap-1">
              {Array.from({ length: MASTERY_WINDOW }, (_, k) => (
                <span key={k} className={`h-3 w-3 rounded-sm ${results[k] === undefined ? "bg-white/10" : results[k] ? "bg-emerald-400" : "bg-red-400"}`} />
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-400">
              {isMastered(p) ? "Mastered (≥ 90% over the last 20)." : `Gate: ${results.length}/${MASTERY_WINDOW} drills, need ≥ ${MASTERY_THRESHOLD * 100}%.`}
            </p>
          </div>
        </div>

        {alerts.length > 0 && (
          <div className="rounded-xl bg-amber-500/5 p-4 text-sm ring-1 ring-amber-400/30" role="status">
            <p className="font-semibold text-amber-200">Re-queued for review</p>
            <ul className="mt-2 space-y-1 text-amber-100/80">
              {alerts.map((a) => <li key={a.skill}>{SKILL_LABEL[a.skill]}: {a.reason === "idle_over_72h" ? "not practised for over 72 hours" : "rolling accuracy below 85%"}</li>)}
            </ul>
          </div>
        )}

        {stuck.map((s) => (
          <div key={s} className="rounded-xl bg-red-500/5 p-4 text-sm ring-1 ring-red-400/30" role="status">
            <p className="font-semibold text-red-200">{SKILL_LABEL[s]}</p>
            <p className="mt-1 text-red-100/80">Stuck: 40+ drills under 90%. Review the walkthrough and the remediation diagram; this skill is not unlocking yet.</p>
            <button type="button" className="btn mt-3 min-h-10" onClick={onOpenLearn}>Open Learn</button>
          </div>
        ))}

        <Collapsible summary={<span className="text-xs uppercase tracking-wide text-slate-400">Unlocked skills</span>} count={state.unlocked.length}>
          <ul className="mt-2 space-y-1 text-sm">
            {SKILL_ORDER.filter((s) => state.unlocked.includes(s)).map((s) => (
              <li key={s} className="flex justify-between gap-2">
                <span className="text-slate-300">{SKILL_LABEL[s]}</span>
                <span className={isMastered(state.skills[s]) ? "text-emerald-300" : "text-slate-400"}>{isMastered(state.skills[s]) ? "mastered" : "learning"}</span>
              </li>
            ))}
          </ul>
        </Collapsible>
      </aside>

    </div>
    <Sprint />
    </div>
  );
}
