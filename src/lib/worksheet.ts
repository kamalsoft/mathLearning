import type { DrillSpec } from "@/core/types";
import type { HookKernel } from "@/core/hookKernel";
import { generateValidated } from "@/core/studio";
import { generateSpec, mulberry32 } from "./drillGen";
import { expectedAnswer } from "./grading";
import { promptText } from "./prompt";
import type { SkillId } from "./skills";

export const MIN_COUNT = 1;
export const MAX_COUNT = 60;

export interface WorksheetItem {
  n: number;
  spec: DrillSpec;
  prompt: string;
  answer: string;
}

export interface Worksheet {
  title: string;
  seed: number;
  items: WorksheetItem[];
}

export interface BuildWorksheetInput {
  skills: SkillId[];
  count: number;
  seed: number;
  kernel?: HookKernel;
}

// Pure: the same seed, skills and count always give the same worksheet.
export function buildWorksheet({ skills, count, seed, kernel }: BuildWorksheetInput): Worksheet {
  if (!Number.isInteger(count) || count < MIN_COUNT || count > MAX_COUNT) {
    throw new RangeError(`count must be an integer from ${MIN_COUNT} to ${MAX_COUNT}`);
  }
  if (skills.length === 0) throw new RangeError("pick at least one skill");

  const rng = mulberry32(seed);
  const items: WorksheetItem[] = Array.from({ length: count }, (_, i) => {
    const skill = skills[Math.floor(rng() * skills.length)];
    // shortcut: the kernel is optional so tests and server code can skip plugins; the UI always passes it.
    const spec = kernel ? generateValidated(skill, rng, kernel) : generateSpec(skill, rng);
    return { n: i + 1, spec, prompt: promptText(spec), answer: expectedAnswer(spec) };
  });
  return { title: "Mental Math Worksheet", seed, items };
}
