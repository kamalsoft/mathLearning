"use client";

import { SKILL_LABEL, type SkillId } from "@/lib/skills";
import type { DailyPlan as Plan } from "@/lib/dailyPlan";

export default function DailyPlan({ plan, onStart }: { plan: Plan; onStart: () => void }) {
  return (
    <section aria-label="Today's plan" className="rounded-xl bg-[#131a26] p-4 ring-1 ring-white/10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">Daily plan · week {plan.week}</p>
          <p className="mt-1 text-lg font-semibold">Today: {plan.items} items · {plan.minutes} minutes</p>
        </div>
        <button type="button" className="btn btn-primary min-h-10" onClick={onStart}>Start today&apos;s plan</button>
      </div>
      {plan.mod9Reminder && <p className="mt-3 text-sm text-amber-200">Reminder: do the mod-9 check on every product and sum.</p>}
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
        <DailyList label="Re-queued" skills={plan.requeued} empty="None" />
        <DailyList label="Due reviews" skills={plan.dueReviews} empty="None" />
        <div>
          <dt className="text-slate-400">Starting with</dt>
          <dd className="text-slate-200">{SKILL_LABEL[plan.activeSkill]}</dd>
        </div>
      </dl>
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
