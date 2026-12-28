// Picks one assignment template for a learner. Pure and seeded: the same seed and inputs give the same pick.
import { ASSIGNMENT_BANK, TIERS, type AssignmentTemplate, type BankItem, type Tier } from "./assignmentBank";
import { mulberry32 } from "./drillGen";
import type { SkillId } from "./skills";
import { AGE_BANDS, STUDY_LEVELS } from "./profileForm";

type AgeBand = (typeof AGE_BANDS)[number];
type StudyLevel = (typeof STUDY_LEVELS)[number];

// A learner gets every tier from easy up to the LOWER of the two ceilings.
// Age: under-13 stops at easy, 13–17 at medium, adults have no limit. Study: school and self-taught stop at medium.
export const AGE_TIER_CEILING: Record<AgeBand, Tier> = {
  "under-13": "easy", "13-17": "medium", "18-24": "hard", "25-44": "hard", "45+": "hard",
};
export const STUDY_TIER_CEILING: Record<StudyLevel, Tier> = {
  school: "medium", "self-taught": "medium", college: "hard", professional: "hard", other: "hard",
};

export function allowedTiers(ageBand: AgeBand, studyLevel: StudyLevel): Tier[] {
  const age = AGE_TIER_CEILING[ageBand];
  const study = STUDY_TIER_CEILING[studyLevel];
  if (!age || !study) throw new RangeError("unknown age band or study level");
  const cap = Math.min(TIERS.indexOf(age), TIERS.indexOf(study));
  return TIERS.slice(0, cap + 1);
}

export interface SelectInput {
  level: number;                      // learner's stage (highest unlocked stage, 1–5)
  unlockedSkills: readonly SkillId[];
  ageBand: AgeBand;
  studyLevel: StudyLevel;
  seed: number;
  excludeIds?: readonly string[];     // template ids assigned within six months
}

export interface Selection {
  template: AssignmentTemplate;
  items: BankItem[];                  // easy → complex
  fallback: boolean;                  // true when every eligible template was excluded and the exclusion was ignored
}

export function selectAssignment(input: SelectInput): Selection {
  const tiers = allowedTiers(input.ageBand, input.studyLevel);
  const eligible = ASSIGNMENT_BANK.filter(
    (t) => t.stage === input.level && input.unlockedSkills.includes(t.skill) && tiers.includes(t.tier),
  );
  if (eligible.length === 0) throw new RangeError("no assignment templates for this level, skills and tier range");
  const excluded = new Set(input.excludeIds ?? []);
  const fresh = eligible.filter((t) => !excluded.has(t.id));
  const pool = fresh.length > 0 ? fresh : eligible;
  const rng = mulberry32(input.seed);
  const template = pool[Math.floor(rng() * pool.length)];
  return { template, items: template.items, fallback: fresh.length === 0 };
}
