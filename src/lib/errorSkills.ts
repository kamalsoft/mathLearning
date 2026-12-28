import type { ErrorTag } from "@/core/types";
import type { SkillId } from "./skills";

// Which skills an error tag points at. Drives the heatmap's targeted quiz and the capstone weighting.
export const TAG_SKILLS: Record<ErrorTag, SkillId[]> = {
  missed_odd_plus_5: ["x5", "x6", "x7", "x9", "x8", "x4", "x3"],
  halving_remainder_error: ["x5", "x6", "x7"],
  wrong_rule_formula: ["x9", "x8", "x4", "x3"],
  neighbor_misalignment: ["x2", "x11", "x12", "x5", "x6", "x7", "x9", "x8", "x4", "x3"],
  ut_pair_window_error: ["ut_2x2", "ut_3x2", "ut_4x3"],
  digit_sum_mismatch: ["mod9"],
};
