import { createKernel, type HookKernel } from "./hookKernel";
import type { AnswerInput, DrillSpec, Grade, LearnerState, RemediationCard } from "./types";
import type { RulesConfig } from "@/lib/rules";
import type { PathConfig } from "@/lib/path";
import { stage1RulesPlugin } from "@/plugins/stage1RulesPlugin";
import { stage2VerificationPlugin } from "@/plugins/stage2VerificationPlugin";
import { stage3UtPlugin } from "@/plugins/stage3UtPlugin";
import { stage4DivisionSquaresPlugin } from "@/plugins/stage4DivisionSquaresPlugin";
import { stage5HybridPlugin } from "@/plugins/stage5HybridPlugin";
import { remediationPlugin } from "@/plugins/remediationPlugin";
import { stateReducerPlugin } from "@/plugins/stateReducerPlugin";
import { generateSpec } from "@/lib/drillGen";
import type { SkillId } from "@/lib/skills";

// Client-safe kernel: everything except persistence (the server owns the JSON write).
export function createStudioKernel(): HookKernel {
  return createKernel([
    stage1RulesPlugin, stage2VerificationPlugin, stage3UtPlugin, stage4DivisionSquaresPlugin,
    stage5HybridPlugin, remediationPlugin, stateReducerPlugin,
  ]);
}

// Every generated drill goes through the kernel's onDrillGenerate waterfall before it is shown.
export function generateValidated(skill: SkillId, rng: () => number, kernel: HookKernel): DrillSpec {
  return kernel.run("onDrillGenerate", generateSpec(skill, rng));
}

export interface SubmitResult {
  state: LearnerState;
  grade: Grade;
  remediation: RemediationCard | null;
}

// The one answer pipeline: validate → classify → remediation → reduce.
export function submitAnswer(kernel: HookKernel, state: LearnerState, input: AnswerInput, now: Date, rules?: RulesConfig, path?: PathConfig): SubmitResult {
  const grade = kernel.run("onAnswerValidate", input);
  if (!grade) throw new Error(`no plugin grades skill ${input.spec.skill}`);
  const remediation = grade.errorTag ? kernel.run("onRemediationSelect", grade.errorTag) ?? null : null;
  const ev = kernel.run("onStateReduce", { state, input, grade, now: now.toISOString(), rules, path });
  return { state: ev.state, grade, remediation };
}
