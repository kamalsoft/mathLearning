// Learn order: module ids in learning sequence, mapped to the section gate (sections.ts). Pure, no state reads.
import type { SectionStatus } from "./sections";
import { DEFAULT_RULES, type RulesConfig } from "./rules";

// Section index per module (0 Foundations, 1-5 Stage 1-5, 6 Errors). Tiers 1-3 are all Stage 1 (one gate).
// The Foundations assessment is its own module (listed last), gated by the same section 0 (the check) as Foundations lessons.
// Stage 1 is locked by the assessment, so the learn page points the learner to Module 10 at the end of the page.
export const FOUNDATIONS_GATE_TEXT = "Complete the Foundations check (Module 10, at the end of this page) to open Stage 1";
export const MODULE_SECTION: Record<string, number> = {
  foundations: 0, assessment: 0, tier1: 1, tier2: 1, tier3: 1, stage2: 2, stage3: 3, stage4: 4, stage5: 5, errors: 6,
};
export const LEARN_ORDER: string[] = ["foundations", "tier1", "tier2", "tier3", "stage2", "stage3", "stage4", "stage5", "errors", "assessment"];

export type ModuleStatusKind = "complete" | "current" | "open" | "locked";
export interface ModuleStatus { id: string; number: number; status: ModuleStatusKind; statusText: string; reason: string | null }

// Completion per module id, from the section statuses (a module is complete when its section is).
export function moduleProgress(statuses: SectionStatus[]): Record<string, boolean> {
  return Object.fromEntries(LEARN_ORDER.map((id) => [id, statuses[MODULE_SECTION[id]]?.status === "complete"]));
}

// Modules in learn order, so numbering and display order cannot diverge. Unknown ids sort last.
export function sortByLearnOrder<T extends { id: string }>(modules: T[]): T[] {
  const rank = (id: string) => (LEARN_ORDER.indexOf(id) === -1 ? LEARN_ORDER.length : LEARN_ORDER.indexOf(id));
  return [...modules].sort((a, b) => rank(a.id) - rank(b.id));
}

// First module in learn order that is not complete; when everything is complete, the last module.
export function firstOpenModule(progress: Record<string, boolean>): string {
  return LEARN_ORDER.find((id) => !progress[id]) ?? LEARN_ORDER[LEARN_ORDER.length - 1];
}

// One status per module, numbered 1..10 in learn order. Locked modules carry the section gate reason.
// A module with no section status is shown as Open with no reason.
export function moduleStatuses(statuses: SectionStatus[]): ModuleStatus[] {
  const current = firstOpenModule(moduleProgress(statuses));
  return LEARN_ORDER.map((id, i) => {
    const sec = statuses[MODULE_SECTION[id]];
    const number = i + 1;
    if (sec?.status === "complete") return { id, number, status: "complete", statusText: "Complete", reason: null };
    // Lesson reading is not recorded, so the assessment is Open (never Current or Locked by lessons) until the check passes.
    if (id === "assessment") return { id, number, status: "open", statusText: "Open", reason: null };
    if (id === current) return { id, number, status: "current", statusText: "Current", reason: null };
    if (!sec || sec.status !== "locked") return { id, number, status: "open", statusText: "Open", reason: null };
    const reason = MODULE_SECTION[id] === 1 ? FOUNDATIONS_GATE_TEXT : sec.lockedText || null;
    return { id, number, status: "locked", statusText: "Locked", reason };
  });
}

// Reading order for the Learn page. The assessment follows Foundations, so it is reached only at the end of the Foundations lessons.
const READING_ORDER = ["foundations", "assessment", ...LEARN_ORDER.filter((id) => id !== "foundations" && id !== "assessment")];

// The modules a learner can move through, in reading order. Stops before the first locked module, so locked stages are never reached or listed.
// visibleIds (Demo only) limits the walk to the modules the visitor may see; unticked modules are skipped, never listed.
// nextLocked is true when the chain ended because the next visible module is locked (the learner has reached the end of the open content).
export function learnChain(statuses: ModuleStatus[], visibleIds?: readonly string[]): { ids: string[]; nextLocked: boolean } {
  const ids: string[] = [];
  for (const id of READING_ORDER) {
    if (visibleIds && !visibleIds.includes(id)) continue;
    if (statuses.find((s) => s.id === id)?.status === "locked") return { ids, nextLocked: true };
    ids.push(id);
  }
  return { ids, nextLocked: false };
}

// Every lesson the Next and Previous buttons walk, as [moduleId, sectionIndex], in reading order. Only modules in chainIds count.
export function lessonSequence(chainIds: readonly string[], modules: readonly { id: string; sections: readonly unknown[] }[]): [string, number][] {
  return chainIds.flatMap((id) => {
    const m = modules.find((x) => x.id === id);
    return m ? m.sections.map((_, s) => [id, s] as [string, number]) : [];
  });
}

// One compact line of finished sections, e.g. "Completed: Foundations, Stage 1". Null when nothing is complete.
const DONE_NAMES = ["Foundations", "Stage 1", "Stage 2", "Stage 3", "Stage 4", "Stage 5", "Errors and Remediations"];
export function completedLine(statuses: ModuleStatus[], visibleIds?: readonly string[]): string | null {
  const shown = visibleIds ? statuses.filter((s) => visibleIds.includes(s.id)) : statuses;
  const done = new Set(shown.filter((s) => s.status === "complete").map((s) => MODULE_SECTION[s.id]));
  const names = DONE_NAMES.filter((_, k) => done.has(k));
  return names.length ? `Completed: ${names.join(", ")}` : null;
}

// The accuracy target that opens a module, in words: "Stage 1 is complete at 90% over your last 20 answers for each skill.".
// The gate stage is the one before the module's stage. Null for Foundations-gated modules (no accuracy target).
export function gateTargetText(rules: RulesConfig | undefined, moduleId: string): string | null {
  const gate = (MODULE_SECTION[moduleId] ?? 0) - 1;
  const r = gate >= 1 ? (rules ?? DEFAULT_RULES).stages[gate - 1] : undefined;
  return r ? `Stage ${gate} is complete at ${Math.round(r.masteryThreshold * 100)}% over your last ${r.masteryWindow} answers for each skill.` : null;
}

// One line under a module title when its practice is locked (the lesson itself stays readable); null when the module is open.
export function lessonLine(status: ModuleStatus | undefined): string | null {
  if (status?.status !== "locked") return null;
  return status.reason ? `Lesson open · Practice locked. ${status.reason}.` : "Lesson open · Practice locked.";
}
