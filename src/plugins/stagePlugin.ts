import type { Plugin } from "@/core/hookKernel";
import type { DrillSpec } from "@/core/types";
import { gradeAnswer } from "@/lib/grading";
import { validateSpec } from "@/lib/validateSpec";

type Kind = DrillSpec["kind"];

// Shared shape for the stage plugins: validate generated specs of its kinds, grade answers of its kinds.
export function stagePlugin(name: string, kinds: Kind[]): Plugin {
  const own = (spec: DrillSpec) => kinds.includes(spec.kind);
  return {
    name,
    apply(kernel) {
      kernel.tap("onDrillGenerate", name, (spec) => (own(spec) ? validateSpec(spec) : spec));
      kernel.tap("onAnswerValidate", name, (input) =>
        own(input.spec) ? gradeAnswer(input.spec, input.submitted) : undefined);
    },
  };
}
