"use client";

import { SKILL_LABEL, type SkillId } from "@/lib/skills";
import type { DailyPlan as Plan } from "@/lib/dailyPlan";

export default function DailyPlan({ plan, onStart }: { plan: Plan; onStart: () => void }) {
  return (
    <section aria-label="Today's plan" className="card border-sky-400/30 bg-sky-400/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-sky-300">Today · week {plan.week}</p>
          <p className="mt-0.5 font-semibold">{plan.items} items · {plan.minutes} minutes</p>
        </div>
        <button type="button" className="btn btn-primary min-h-10" onClick={onStart}>Start today&apos;s plan</button>
      </div>
      {plan.mod9Reminder && <p className="mt-2 text-sm text-amber-200">Reminder: do the mod-9 check on every product and sum.</p>}
      <details className="mt-2 text-sm">
        <summary className="min-h-10 cursor-pointer py-2 text-slate-300 [&::-webkit-details-marker]:hidden">Plan details</summary>
        <dl className="grid gap-2 pb-1 sm:grid-cols-3">
          <DailyList label="Re-queued" skills={plan.requeued} empty="None" />
          <DailyList label="Due reviews" skills={plan.dueReviews} empty="None" />
          <div>
            <dt className="text-slate-400">Starting with</dt>
            <dd className="text-slate-200">{SKILL_LABEL[plan.activeSkill]}</dd>
          </div>
        </dl>
      </details>
    </section>
  );
}

function DailyList({ label, skills, empty }: { label: string; skills: SkillId[]; empty: string }) {
  return (
    <div>
      <dt className="text-slate-400">{label}</dt>
      <dd className="text-slate-200">{skills.length ? skills.map((s) => SKILL_LABEL[s]).join(", ") : empty}</dd>
    </div>
  );
}
