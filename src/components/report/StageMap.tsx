import { STAGE_CARDS } from "@/components/auth/LandingPage";
import { STATUS_LABEL, levelSummary, opensAfter, stageStatus, type StripStage, type StripStatus } from "@/components/learn/levelStripModel";
import { SKILL_ORDER, SKILL_STAGE, isMastered, type SkillId, type SkillProgress } from "@/lib/skills";

// Report "Stage map": five stages, stacked below md and in five columns from md up.
// Status is written as text, never colour alone. No animation, so reduced motion needs no handling.
export function StageMap({ level, skills }: { level: number; skills: Partial<Record<SkillId, SkillProgress>> }) {
  const stageSkills = SKILL_ORDER.filter((s) => SKILL_STAGE[s] === level);
  const mastered = stageSkills.filter((s) => isMastered(skills[s])).length;

  return (
    <section aria-labelledby="stage-map-title" className="min-w-0 space-y-4 rounded-2xl bg-[#131a26] p-6 ring-1 ring-white/10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="stage-map-title" className="text-lg font-semibold">Stage map</h2>
        <p className="text-sm font-medium text-slate-200">{levelSummary(level, STAGE_CARDS.length, mastered, stageSkills.length)}</p>
      </div>
      <ol className="grid gap-3 md:grid-cols-5">
        {STAGE_CARDS.map((s) => <StageStep key={s.stage} item={s} status={stageStatus(level, s.stage)} />)}
      </ol>
    </section>
  );
}

function StageStep({ item, status }: { item: StripStage; status: StripStatus }) {
  const statusTone = status === "current" ? "font-semibold text-amber-200" : status === "unlocked" ? "text-emerald-200" : "text-slate-400";
  return (
    <li aria-current={status === "current" ? "step" : undefined} className="flex min-w-0 items-start gap-3 rounded-xl p-2 md:flex-col md:items-center md:text-center">
      <span
        aria-hidden="true"
        className={`landing-display flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ring-1 ${
          status === "current" ? "bg-amber-200 text-slate-900 ring-amber-200" : status === "unlocked" ? "bg-emerald-500/20 text-emerald-200 ring-emerald-400/40" : "text-slate-400 ring-white/15"
        }`}
      >
        {item.stage}
      </span>
      <div className="min-w-0 space-y-1">
        <p className="font-medium text-slate-100"><span className="sr-only">Stage {item.stage}, </span>{item.title}</p>
        <p className={`text-xs ${statusTone}`}>{STATUS_LABEL[status]}</p>
        <p className="text-sm text-slate-300">{item.text}</p>
        {item.stage > 1 && <p className="text-xs text-slate-400">{opensAfter(item.stage)}</p>}
      </div>
    </li>
  );
}
