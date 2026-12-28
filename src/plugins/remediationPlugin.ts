import type { Plugin } from "@/core/hookKernel";
import type { RemediationCard } from "@/core/types";

// onRemediationSelect (Bail): first matching micro-diagram for an errorTag (CLAUDE.md §2.6).
const CARDS: Record<string, RemediationCard> = {
  missed_odd_plus_5: { errorTag: "missed_odd_plus_5", diagram: "tier2_odd_parity", title: "Missed the +5 for an odd digit", hint: "When the current digit d is odd, add 5 to its column. Check d's parity before writing." },
  halving_remainder_error: { errorTag: "halving_remainder_error", diagram: "tier2_odd_parity", title: "Halving slip (floor n/2)", hint: "Use the neighbor's half rounded down, ⌊n/2⌋. The dropped .5 is the odd-digit +5, not an extra unit." },
  wrong_rule_formula: { errorTag: "wrong_rule_formula", diagram: "tier3_complement", title: "Wrong rule formula", hint: "Write the column formula before the number. Tier 3 uses 10−d for the rightmost digit and 9−d for the rest." },
  neighbor_misalignment: { errorTag: "neighbor_misalignment", diagram: "tier3_complement", title: "Neighbor misaligned", hint: "Each column reads its RIGHT neighbor. Start with the leading 0 and move left one column at a time." },
  ut_pair_window_error: { errorTag: "ut_pair_window_error", diagram: "ut_window", title: "UT window missed a pair", hint: "Sweep the column: list every digit pair whose positions sum to the column, outside first, then add the carry." },
  digit_sum_mismatch: { errorTag: "digit_sum_mismatch", diagram: "mod9_drill", title: "Failed the mod-9 check", hint: "Digit sums of the factors, multiplied mod 9, must match the answer's digit sum mod 9. Recheck the column that broke it." },
};

export const remediationPlugin: Plugin = {
  name: "RemediationDiagramPlugin",
  apply(kernel) {
    kernel.tap("onRemediationSelect", this.name, (tag) => CARDS[tag]);
  },
};

export const REMEDIATION_CARDS = CARDS;
