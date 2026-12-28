// Pure assignment logic: level detection, skill selection, building and grading assignments.
// Never touches learner progress: submissions do not call the reducer.
import { randomUUID } from "node:crypto";
import type { HookKernel } from "@/core/hookKernel";
import type { LearnerState } from "@/core/types";
import { generateValidated } from "@/core/studio";
import { generateSpec, mulberry32 } from "./drillGen";
import { gradeAnswer, expectedAnswer } from "./grading";
import { promptText } from "./prompt";
import { orderFor, stageFor, type SkillId } from "./skills";
import type { PathConfig } from "./path";
import { TAG_SKILLS } from "./errorSkills";
import { DEFAULT_SCHEDULE, periodKey, type Schedule } from "./assignmentSchedule";
import type { Selection } from "./assignmentSelect";
import { AssignmentError, type Assignment, type AssignmentItem, type ItemResult, type SubmittedAnswer } from "./assignmentTypes";

export const ASSIGNMENT_MIN_COUNT = 1;
export const ASSIGNMENT_MAX_COUNT = 30;
export const ASSIGNMENT_DEFAULT_COUNT = 12;

// Highest stage among unlocked skills (1–5).
export function assignmentLevel(state: LearnerState, path?: PathConfig): number {
  return Math.max(1, ...state.unlocked.map((s) => stageFor(s, path)));
}

// Unlocked skills at the level's stage, plus unlocked skills linked to open error tags. Falls back to the active skill.
export function assignmentSkills(state: LearnerState, path?: PathConfig): SkillId[] {
  const level = assignmentLevel(state, path);
  const picked = new Set<SkillId>(state.unlocked.filter((s) => stageFor(s, path) === level));
  for (const [tag, count] of Object.entries(state.openErrorTags)) {
    if (!count || count <= 0) continue;
    for (const s of TAG_SKILLS[tag as keyof typeof TAG_SKILLS] ?? []) {
      if (state.unlocked.includes(s)) picked.add(s);
    }
  }
  const skills = orderFor(path).filter((s) => picked.has(s));
  return skills.length > 0 ? skills : [state.activeSkill];
}

export interface BuildAssignmentInput {
  state: LearnerState;
  count?: number;
  seed: number;
  kernel?: HookKernel;
  now: Date;
  path?: PathConfig;
}

// Deterministic per seed: one seeded RNG drives every item, so the specs differ from item to item.
export function buildAssignment({ state, count = ASSIGNMENT_DEFAULT_COUNT, seed, kernel, now, path }: BuildAssignmentInput): Assignment {
  if (!Number.isInteger(count) || count < ASSIGNMENT_MIN_COUNT || count > ASSIGNMENT_MAX_COUNT) {
    throw new RangeError(`count must be an integer from ${ASSIGNMENT_MIN_COUNT} to ${ASSIGNMENT_MAX_COUNT}`);
  }
  const skills = assignmentSkills(state, path);
  const level = assignmentLevel(state, path);
  const rng = mulberry32(seed);
  const built = Array.from({ length: count }, (_, i) => {
    const skill = skills[i % skills.length];
    const spec = kernel ? generateValidated(skill, rng, kernel) : generateSpec(skill, rng);
    const prompt = promptText(spec);
    return { skill, spec, prompt, answer: expectedAnswer(spec), complexity: (prompt.match(/\d/g) ?? []).length };
  });
  // Easy → complex: stable sort by prompt digit count, then renumber.
  const items: AssignmentItem[] = built
    .sort((a, b) => a.complexity - b.complexity)
    .map(({ complexity: _c, ...item }, i) => ({ n: i + 1, ...item }));
  return {
    id: randomUUID(),
    title: `Assignment · Stage ${level} · ${count} items`,
    level,
    skills,
    seed,
    createdAt: now.toISOString(),
    items,
  };
}

export interface TemplateAssignmentInput {
  selection: Selection;
  count?: number;
  seed: number;
  now: Date;
  schedule?: Schedule;
}

// Builds a learner assignment from a bank template (BUG-009). Items keep the bank's easy → complex order.
// shortcut: the bank has 10 items per template, so count is capped at 10; upgrade by joining several templates.
// shortcut: the admin's chosen schedule is used only for this assignment's periodKey; no schedule is stored yet (BUG-011).
export function assignmentFromTemplate({ selection, count = ASSIGNMENT_DEFAULT_COUNT, seed, now, schedule = DEFAULT_SCHEDULE }: TemplateAssignmentInput): Assignment {
  const { template, items: bankItems } = selection;
  const items: AssignmentItem[] = bankItems.slice(0, count).map((i) => ({ n: i.n, skill: i.skill, spec: i.spec, prompt: i.prompt, answer: i.answer }));
  return {
    id: randomUUID(),
    title: `Assignment · Stage ${template.stage} · ${items.length} items`,
    level: template.stage,
    skills: [template.skill],
    seed,
    createdAt: now.toISOString(),
    items,
    templateId: template.id,
    tier: template.tier,
    periodKey: periodKey(now, schedule),
  };
}

export interface SubmissionGrade {
  score: number;
  total: number;
  percent: number;
  perItem: ItemResult[];
}

// Missing answers grade as wrong with submitted "". Unknown or duplicated item numbers are rejected.
export function gradeSubmission(assignment: Assignment, answers: SubmittedAnswer[]): SubmissionGrade {
  const known = new Map(assignment.items.map((item) => [item.n, item]));
  const given = new Map<number, string>();
  for (const a of answers) {
    if (!known.has(a.n)) throw new AssignmentError(`item ${a.n} is not part of this assignment`, 422);
    if (given.has(a.n)) throw new AssignmentError(`item ${a.n} was answered more than once`, 422);
    given.set(a.n, a.submitted);
  }
  const perItem: ItemResult[] = assignment.items.map((item) => {
    const submitted = given.get(item.n) ?? "";
    const grade = gradeAnswer(item.spec, submitted);
    return { n: item.n, skill: item.skill, submitted, expected: grade.expected, correct: grade.correct, errorTag: grade.errorTag };
  });
  const total = perItem.length;
  const score = perItem.filter((r) => r.correct).length;
  return { score, total, percent: total === 0 ? 0 : Math.round((score / total) * 100), perItem };
}
