// Pure helpers for the stage stepper and the Learn one-liner. Kept free of React so they can be unit-tested.
export type StripStatus = "current" | "unlocked" | "locked";
export type StripStage = { readonly stage: number; readonly title: string; readonly text: string };

export const STATUS_LABEL: Record<StripStatus, string> = { current: "Current", unlocked: "Unlocked", locked: "Locked" };

// `level` is the learner's current stage: lower stages are unlocked, higher stages locked.
export function stageStatus(level: number, stage: number): StripStatus {
  return stage === level ? "current" : stage < level ? "unlocked" : "locked";
}

// Report stage map: the skill counts for the current stage.
export function levelSummary(level: number, totalStages: number, mastered: number, skillsInStage: number): string {
  return `Stage ${level} of ${totalStages} · ${mastered} of ${skillsInStage} skills mastered`;
}

// Learn page: the single line, e.g. "Stage 2 · Verification · Next: Stage 3 opens at the accuracy target".
export function learnLine(level: number, items: readonly StripStage[]): string {
  const title = items.find((s) => s.stage === level)?.title ?? "";
  const head = `Stage ${level} · ${title}`;
  return items.some((s) => s.stage === level + 1)
    ? `${head} · Next: Stage ${level + 1} opens at the accuracy target`
    : `${head} · Final stage`;
}

// What opens a stage: the locked reason shown in the stage map.
export function opensAfter(stage: number): string {
  return stage <= 1 ? "Starting stage, open from the first lesson." : `Opens after Stage ${stage - 1} reaches its accuracy target.`;
}

// Learn header: "4 of 6 modules complete". Counts modules, the same units as the module list.
export function sectionsDoneText(done: number, total: number): string {
  return `${done} of ${total} modules complete`;
}
