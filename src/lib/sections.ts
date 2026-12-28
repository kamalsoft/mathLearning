// Sequential sections: 0 Foundations, 1-5 Stage 1-5, 6 Errors and Remediations. Pure, shared by the server gate and the Learn UI.
// Section k (1-5) is the stage k, so a skill's section index is its stage number.
import type { LearnerState } from "@/core/types";
import { canAdvance, DEFAULT_RULES, type RulesConfig } from "./rules";
import { orderFor, stageFor, type SkillId } from "./skills";
import type { PathConfig } from "./path";

export const SECTION_TITLES = [
  "Foundations", "Stage 1 Foundations", "Stage 2 Verification", "Stage 3 UT two-finger",
  "Stage 4 Division & squares", "Stage 5 Hybrid shortcuts", "Errors and Remediations",
] as const;
export const SECTION_COUNT = SECTION_TITLES.length;
export const ERRORS_SECTION = 6;
export const FOUNDATIONS_ITEMS = 10;
export const FOUNDATIONS_PASS = 0.8;
// shortcut: the check draws from Stage 1 skills only, not every foundations lesson; upgrade when lessons get their own items.
export const FOUNDATIONS_SKILLS: SkillId[] = ["x2", "x11", "x12", "x5", "x6", "x7", "x9", "x8", "x4", "x3"];

export interface FoundationsCheckRecord { correct: number; total: number; attempts: number; passed: boolean; passedAt: string | null }
export interface SectionOverride { section: number; by: string; at: string; note: string }
export interface SectionsRecord { foundationsCheck?: FoundationsCheckRecord; overrides?: SectionOverride[] }

export type SectionStatusKind = "complete" | "current" | "open" | "locked";
export interface SectionStatus { index: number; title: string; status: SectionStatusKind; statusText: string; lockedText: string | null }

// Name used after "Complete ... to open": "Stage 1", "Errors and Remediations".
const openName = (k: number) => (k === 0 ? "Foundations" : k === ERRORS_SECTION ? SECTION_TITLES[k] : `Stage ${k}`);
const gateName = (k: number) => (k === 0 ? "the Foundations check" : `Stage ${k}`);
export const lockedSentence = (k: number): string => `Complete ${gateName(k - 1)} to open ${openName(k)}`;

// Stage target: every skill of the stage is unlocked and passes the admin rules (same canAdvance as skill unlocks).
export function stageComplete(state: LearnerState, stage: 1 | 2 | 3 | 4 | 5, rules: RulesConfig = DEFAULT_RULES, path?: PathConfig): boolean {
  const skills = orderFor(path).filter((s) => stageFor(s, path) === stage);
  if (skills.length === 0 || !skills.every((s) => state.unlocked.includes(s))) return false;
  return canAdvance(state, stage, rules, path).allowed;
}

// Done = the section's own target is met (ignores whether the section is open).
function sectionDone(state: LearnerState, k: number, rules: RulesConfig, path?: PathConfig): boolean {
  if (k === 0) return state.sections?.foundationsCheck?.passed === true;
  // Errors is complete only after Stage 5 and with no open error tags (an empty tag map is vacuously "every tag closed").
  if (k === ERRORS_SECTION) return stageComplete(state, 5, rules, path) && Object.values(state.openErrorTags).every((n) => !n);
  return stageComplete(state, k as 1 | 2 | 3 | 4 | 5, rules, path);
}

// Complete = open AND done. Because open needs the prior section complete, a section is Complete only when every earlier one is.
export function sectionComplete(state: LearnerState, k: number, rules: RulesConfig = DEFAULT_RULES, path?: PathConfig, demo = false): boolean {
  return sectionOpen(state, k, rules, path, demo) && sectionDone(state, k, rules, path);
}

// Open = Foundations, or an admin override, or the prior section complete. Demo accounts are never gated.
export function sectionOpen(state: LearnerState, k: number, rules: RulesConfig = DEFAULT_RULES, path?: PathConfig, demo = false): boolean {
  if (demo || k <= 0) return true;
  const overrides = state.sections?.overrides;
  if (Array.isArray(overrides) && overrides.some((o) => o.section === k)) return true;
  return sectionComplete(state, k - 1, rules, path, demo);
}

export function sectionStatuses(state: LearnerState, rules: RulesConfig = DEFAULT_RULES, path?: PathConfig, demo = false): SectionStatus[] {
  let currentSeen = false;
  return SECTION_TITLES.map((title, k) => {
    const open = sectionOpen(state, k, rules, path, demo);
    let status: SectionStatusKind;
    if (open && sectionDone(state, k, rules, path)) status = "complete";
    else if (open && !currentSeen) { status = "current"; currentSeen = true; }
    else if (open) status = "open";
    else status = "locked";
    const statusText = { complete: "Complete", current: "Current", open: "Open", locked: "Locked" }[status];
    return { index: k, title, status, statusText, lockedText: open ? null : lockedSentence(k) };
  });
}

// Server gate: the first section a skill needs that is still closed, or null when every skill's section is open.
export function closedSectionFor(state: LearnerState, skill: SkillId, rules: RulesConfig = DEFAULT_RULES, path?: PathConfig): number | null {
  const k = stageFor(skill, path);
  return sectionOpen(state, k, rules, path) ? null : k;
}

// One-line Learn summary: "Section 2 of 7 · Stage 1 Foundations · Next stage opens when this section is complete". Future stages are not named.
export function sectionSummary(statuses: SectionStatus[]): string {
  const cur = statuses.find((s) => s.status === "current");
  if (!cur) return "All sections complete";
  const head = `Section ${cur.index + 1} of ${SECTION_COUNT} · ${cur.title}`;
  return cur.index < ERRORS_SECTION ? `${head} · Next stage opens when this section is complete` : `${head} · Final section`;
}
