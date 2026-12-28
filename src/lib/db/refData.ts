// Reference lists the repositories check against. They must match the seeds in migrations/001_init.sql (a test compares them).
import type { ErrorTag } from "../../core/types";

export const ERROR_TAGS: ErrorTag[] = [
  "missed_odd_plus_5", "halving_remainder_error", "wrong_rule_formula",
  "neighbor_misalignment", "ut_pair_window_error", "digit_sum_mismatch",
];
