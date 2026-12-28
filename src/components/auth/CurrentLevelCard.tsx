import { STAGE_CARDS } from "@/components/auth/LandingPage";
import { LevelBento } from "@/components/auth/LevelBento";
import { SKILL_ORDER, SKILL_STAGE, isMastered, type SkillId, type SkillProgress } from "@/lib/skills";

// Signed-in "Your learning level": current stage, skills mastered in it, and the locked stages ahead.
export function CurrentLevelCard({ level, skills }: { level: number; skills: Partial<Record<SkillId, SkillProgress>> }) {
  const stageSkills = SKILL_ORDER.filter((s) => SKILL_STAGE[s] === level);
  const mastered = stageSkills.filter((s) => isMastered(skills[s])).length;
  const pct = stageSkills.length ? Math.round((mastered / stageSkills.length) * 100) : 0;
  const current = STAGE_CARDS.find((c) => c.stage === level);
  const next = STAGE_CARDS.find((c) => c.stage === level + 1);

  return (
    <section aria-labelledby="current-level-title" className="levels-v2 landing-edge min-w-0 rounded-2xl">
      <div className="landing-panel landing-inner min-w-0 space-y-6 p-5 sm:p-6">
        <div className="grid min-w-0 gap-5 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="flex min-w-0 items-center gap-4">
            <span aria-hidden="true" className="landing-display landing-numeral landing-gradient-text">{level}</span>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-[0.25em] text-amber-200">Your learning level</p>
              <h2 id="current-level-title" className="mt-1 break-words text-2xl font-semibold text-slate-100">Stage {level} · {current?.title}</h2>
            </div>
          </div>
          <div className="min-w-0 space-y-2">
            <p className="text-sm text-slate-300">
              <span className="font-semibold text-slate-100">{mastered} of {stageSkills.length} skills mastered</span> in this stage
            </p>
            <div
              role="progressbar"
              aria-label={`Stage ${level} skills mastered`}
              aria-valuemin={0}
              aria-valuemax={stageSkills.length}
              aria-valuenow={mastered}
              className="landing-bar"
            >
              <span style={{ width: `${pct}%` }} />
            </div>
            <p className="text-xs text-slate-400">
              {next ? `Next: Stage ${next.stage} · ${next.title}. It opens when you reach the accuracy target here.` : "You have reached the last stage."}
            </p>
          </div>
        </div>
        <LevelBento items={STAGE_CARDS} level={level} />
      </div>
    </section>
  );
}
