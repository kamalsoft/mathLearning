import type { DrillSpec, ErrorTag } from "@/core/types";
import type { SkillId } from "@/lib/skills";
import type { Stage1RuleId } from "@/lib/stage1Rules";
import { DIAGRAMS } from "@/lib/diagrams";
import { FOUNDATIONS_ITEMS, FOUNDATIONS_PASS } from "@/lib/sections";

// Learn content. Each section reads top to bottom: prose and worked examples, the section's own questions inline, and a closing "Try 3" set (ungraded).
export type Block =
  | { type: "p"; text: string }
  | { type: "callout"; tone: "tip" | "note" | "warn"; text: string }
  | { type: "formula"; lines: string[] }
  | { type: "list"; items: string[] }
  | { type: "mermaid"; chart: keyof typeof DIAGRAMS; caption: string }
  | { type: "stepper"; spec: DrillSpec; caption?: string }
  | { type: "try"; spec: DrillSpec; prompt?: string }
  | { type: "checkpoint"; skills: SkillId[]; title: string }
  | { type: "example"; skill: Stage1RuleId; digits: number; template: string } // {n} number, {zn} zero-prefixed, {answer}
  | { type: "walkthrough"; skill: Stage1RuleId; digits?: number; caption?: string }
  | { type: "foundations-check" }; // graded; rendered only as the last step of Foundations

export interface LearnSection { id: string; title: string; blocks: Block[] }
export interface LearnModule { id: string; title: string; blurb: string; sections: LearnSection[] }

export const ERROR_GUIDE: { tag: ErrorTag; label: string; meaning: string; fix: string; diagram: keyof typeof DIAGRAMS }[] = [
  { tag: "missed_odd_plus_5", label: "Missed +5 on an odd digit", meaning: "An odd digit's +5 was skipped. Every error is exactly 5 in one column.", fix: "Check the parity of d before writing its column.", diagram: "tier12" },
  { tag: "halving_remainder_error", label: "Neighbor half rounded wrong", meaning: "The neighbor's half was rounded wrong. Every error is exactly 1 in one column.", fix: "Use ⌊n/2⌋: drop the .5, and move the odd +5 to its own column.", diagram: "tier12" },
  { tag: "wrong_rule_formula", label: "Wrong column formula", meaning: "The column formula itself was wrong (for example 10 − d where 9 − d belongs).", fix: "Write the Right / Middle / Leading formula before filling in numbers.", diagram: "tier3" },
  { tag: "neighbor_misalignment", label: "Answer shifted, or wrong neighbor", meaning: "The answer is shifted by one place, or a column read the wrong neighbor.", fix: "Start from the leading 0 and read each column's right neighbor.", diagram: "tier3" },
  { tag: "ut_pair_window_error", label: "Digit pair missed or counted twice", meaning: "A digit pair was missed or double-counted in a UT column.", fix: "List the pairs for each column, outside first, before adding.", diagram: "ut" },
  { tag: "digit_sum_mismatch", label: "Digit sums do not match", meaning: "The answer fails the mod-9 check, so there is an arithmetic slip.", fix: "Recheck the column where the digit sums stop matching.", diagram: "mod9" },
];

export const LEARN_MODULES: LearnModule[] = [
  {
    id: "foundations",
    title: "Foundations",
    blurb: "The method, the leading 0, and the one idea behind every rule.",
    sections: [
      {
        id: "why-right-to-left",
        title: "Why the Trachtenberg system works right to left",
        blocks: [
          { type: "p", text: "Jakow Trachtenberg developed this system while he was imprisoned during the Second World War. Its core habit is to work right to left, one column at a time, so every answer digit is finished as soon as it is written." },
          { type: "mermaid", chart: "stageFlow", caption: "The five stages, in the order you learn them." },
          { type: "p", text: "Each column needs only three things: its own digit d, the digit to its right (the neighbor n), and the carry from the column before. Nothing else is remembered." },
          { type: "stepper", spec: { kind: "mul1", skill: "x2", a: 41523 }, caption: "Watch 41523 × 2 move one column at a time." },
          { type: "checkpoint", skills: ["x2"], title: "Try 3 · ×2" },
        ],
      },
      {
        id: "leading-zero",
        title: "The leading 0 and the right neighbor",
        blocks: [
          { type: "example", skill: "x2", digits: 3, template: "Prepend a 0 to the multiplicand: {n} becomes {zn}. The 0 is an extra column on the left. It exists so that the leftmost real digit still gets its neighbor term and its carry is written." },
          { type: "walkthrough", skill: "x2", digits: 3, caption: "Step through the leading-0 example. The 0 is the last column." },
          { type: "p", text: "A column always reads its right neighbor. For the rightmost column there is no neighbor, so only its own term counts. This is why each Tier 2 and Tier 3 formula has a separate Right, Middle, and Leading version." },
          { type: "formula", lines: ["Right column:   own term only", "Middle column: own term + neighbor term + carry", "Leading 0:      neighbor term + carry"] },
          { type: "example", skill: "x2", digits: 5, template: "A 5-digit example of the same framing: {n} becomes {zn}, and × 2 gives {answer}." },
          { type: "try", spec: { kind: "mul1", skill: "x2", a: 30415 }, prompt: "Try it: 30415 × 2 (write the answer, then press check)." },
          { type: "mermaid", chart: "decisionMap", caption: "Which tier a rule belongs to, and how each column is read." },
          { type: "checkpoint", skills: ["x2"], title: "Try 3 · leading 0" },
        ],
      },
      {
        id: "units-and-tens",
        title: "Units and tens: the one idea behind every rule",
        blocks: [
          { type: "p", text: "Every rule is the same identity. For a rule k, split k × d into a units part U(d), which stays in its own column, and a tens part T(d), which is carried into the column on the left." },
          { type: "formula", lines: ["k × d = U(d) + 10 × T(d)", "Column raw value = U(own digit) + T(right neighbor)"] },
          { type: "p", text: "Once you see the split, the rule tables are not memory tricks. They are the two halves of the product, arranged so that the tens land in the next column." },
          { type: "stepper", spec: { kind: "mul1", skill: "x5", a: 24680 }, caption: "×5 splits each digit into a tens half and a units half." },
          { type: "checkpoint", skills: ["x5"], title: "Try 3 · the split" },
        ],
      },
    ],
  },
  {
    id: "tier1",
    title: "Stage 1 · Tier 1: adding (×2, ×11, ×12)",
    blurb: "The simplest rules: each column adds its digit and its neighbor.",
    sections: [
      {
        id: "x2",
        title: "×2: double the digit, add the carry",
        blocks: [
          { type: "p", text: "Double each digit and carry the tens. For ×2 the neighbor adds nothing, so the carry does all the work." },
          { type: "formula", lines: ["Right: 2d", "Middle: 2d + carry", "Leading 0: carry"] },
          { type: "walkthrough", skill: "x2", digits: 3 },
          { type: "try", spec: { kind: "mul1", skill: "x2", a: 40213 } },
          { type: "checkpoint", skills: ["x2"], title: "Try 3 · ×2" },
        ],
      },
      {
        id: "x11",
        title: "×11: each column is d + n",
        blocks: [
          { type: "p", text: "Multiplying by 11 is 10 × n + n. Each column gets its own digit plus its right neighbor, so the number is just added to itself shifted one place." },
          { type: "formula", lines: ["Right: d", "Middle: d + n + carry", "Leading 0: n + carry"] },
          { type: "walkthrough", skill: "x11", digits: 3 },
          { type: "try", spec: { kind: "mul1", skill: "x11", a: 61730 } },
          { type: "checkpoint", skills: ["x11"], title: "Try 3 · ×11" },
        ],
      },
      {
        id: "x12",
        title: "×12: twice the digit plus the neighbor",
        blocks: [
          { type: "p", text: "×12 is ×10 plus ×2. Each column gets twice its digit plus its right neighbor." },
          { type: "formula", lines: ["Right: 2d", "Middle: 2d + n + carry", "Leading 0: n + carry"] },
          { type: "walkthrough", skill: "x12", digits: 3 },
          { type: "try", spec: { kind: "mul1", skill: "x12", a: 25604 } },
          { type: "checkpoint", skills: ["x12"], title: "Try 3 · ×12" },
        ],
      },
    ],
  },
  {
    id: "tier2",
    title: "Stage 1 · Tier 2: half neighbor (×5, ×6, ×7)",
    blurb: "The neighbor contributes half its value, and odd digits add 5.",
    sections: [
      {
        id: "half-and-odd",
        title: "The half neighbor and the odd +5",
        blocks: [
          { type: "p", text: "Half of a digit is a carry into the next column. For ×5, 5d = 10 × ⌊d/2⌋ + 5 × (d is odd): the tens part goes left as ⌊n/2⌋, and the 5 stays in its own column." },
          { type: "callout", tone: "tip", text: "Parity first: check whether d is odd before writing its column. That is where missed_odd_plus_5 errors come from." },
          { type: "walkthrough", skill: "x5", digits: 3 },
          { type: "try", spec: { kind: "mul1", skill: "x5", a: 81357 } },
          { type: "checkpoint", skills: ["x5"], title: "Try 3 · ×5" },
        ],
      },
      {
        id: "x6",
        title: "×6: d + half neighbor + odd 5",
        blocks: [
          { type: "p", text: "×6 = 1 × d + 5 × d. The units part is d plus the odd 5, and the tens part is ⌊d/2⌋ going left." },
          { type: "formula", lines: ["Right: d + 5·odd(d)", "Middle: d + ⌊n/2⌋ + 5·odd(d) + carry", "Leading 0: ⌊n/2⌋ + carry"] },
          { type: "walkthrough", skill: "x6", digits: 3 },
          { type: "try", spec: { kind: "mul1", skill: "x6", a: 73528 } },
          { type: "checkpoint", skills: ["x6"], title: "Try 3 · ×6" },
        ],
      },
      {
        id: "x7",
        title: "×7: twice d + half neighbor + odd 5",
        blocks: [
          { type: "p", text: "×7 = 2 × d + 5 × d. The units part is 2d plus the odd 5, and the tens part goes left as ⌊n/2⌋." },
          { type: "formula", lines: ["Right: 2d + 5·odd(d)", "Middle: 2d + ⌊n/2⌋ + 5·odd(d) + carry", "Leading 0: ⌊n/2⌋ + carry"] },
          { type: "walkthrough", skill: "x7", digits: 3 },
          { type: "try", spec: { kind: "mul1", skill: "x7", a: 90417 } },
          { type: "checkpoint", skills: ["x7"], title: "Try 3 · ×7" },
        ],
      },
    ],
  },
  {
    id: "tier3",
    title: "Stage 1 · Tier 3: subtraction (×9, ×8, ×4, ×3)",
    blurb: "Complements (what is left to 10, or to 9), with leading-0 offsets.",
    sections: [
      {
        id: "x9",
        title: "×9: subtract from ten",
        blocks: [
          { type: "p", text: "9d = 10 × (d − 1) + (10 − d). The rightmost column writes 10 − d. A middle column writes 10 − d from its own digit plus n − 1 from its neighbor, which is (9 − d) + n. The leading 0 writes n − 1." },
          { type: "formula", lines: ["Right: 10 − d", "Middle: (9 − d) + n + carry", "Leading 0: n − 1 + carry"] },
          { type: "walkthrough", skill: "x9", digits: 3 },
          { type: "try", spec: { kind: "mul1", skill: "x9", a: 68314 } },
          { type: "checkpoint", skills: ["x9"], title: "Try 3 · ×9" },
        ],
      },
      {
        id: "x8",
        title: "×8: twice the complement",
        blocks: [
          { type: "p", text: "8d = 10 × (d − 2) + 2(10 − d). The complement doubles: 2(10 − d) on the right, 2(9 − d) + n in the middle, and n − 2 at the leading 0." },
          { type: "formula", lines: ["Right: 2(10 − d)", "Middle: 2(9 − d) + n + carry", "Leading 0: n − 2 + carry"] },
          { type: "walkthrough", skill: "x8", digits: 3 },
          { type: "try", spec: { kind: "mul1", skill: "x8", a: 17389 } },
          { type: "checkpoint", skills: ["x8"], title: "Try 3 · ×8" },
        ],
      },
      {
        id: "x4",
        title: "×4: complement plus the odd 5",
        blocks: [
          { type: "p", text: "4d = 10 × (⌊d/2⌋ − 1) + (10 − d) + 5 × (d is odd). The rightmost column writes (10 − d) plus 5 if d is odd, and the neighbor term is ⌊n/2⌋ − 1." },
          { type: "callout", tone: "note", text: "The rightmost column is (10 − d) plus 5 when d is odd. Use this form." },
          { type: "formula", lines: ["Right: (10 − d) + 5·odd(d)", "Middle: (9 − d) + ⌊n/2⌋ + 5·odd(d) + carry", "Leading 0: ⌊n/2⌋ − 1 + carry"] },
          { type: "walkthrough", skill: "x4", digits: 3 },
          { type: "try", spec: { kind: "mul1", skill: "x4", a: 95806 } },
          { type: "checkpoint", skills: ["x4"], title: "Try 3 · ×4" },
        ],
      },
      {
        id: "x3",
        title: "×3: the 2(10 − d) complement with the odd 5",
        blocks: [
          { type: "p", text: "3d = 10 × (⌊d/2⌋ − 2) + 2(10 − d) + 5·odd(d). The complement works because 3d and −2d agree mod 10 once the odd 5 is applied." },
          { type: "formula", lines: ["Right: 2(10 − d) + 5·odd(d)", "Middle: 2(9 − d) + ⌊n/2⌋ + 5·odd(d) + carry", "Leading 0: ⌊n/2⌋ − 2 + carry"] },
          { type: "walkthrough", skill: "x3", digits: 3 },
          { type: "try", spec: { kind: "mul1", skill: "x3", a: 53049 } },
          { type: "checkpoint", skills: ["x3"], title: "Try 3 · ×3" },
        ],
      },
    ],
  },
  {
    id: "stage2",
    title: "Stage 2 · Eleven Rule (adding columns) and mod 9 (digit-sum check)",
    blurb: "Add faster with ticks, and check every answer.",
    sections: [
      {
        id: "eleven-rule",
        title: "Adding with the Eleven Rule",
        blocks: [
          { type: "p", text: "Add each column with a running sum. Each time the running sum reaches 11, take a tick and subtract 11. The column total is ticks × 11 + the remainder, which equals the plain sum." },
          { type: "mermaid", chart: "eleven", caption: "Eleven Rule ticks." },
          { type: "stepper", spec: { kind: "add", skill: "eleven_add", addends: [4537, 2846, 1913] }, caption: "Three addends, column by column." },
          { type: "try", spec: { kind: "add", skill: "eleven_add", addends: [8216, 3975, 2648] } },
          { type: "checkpoint", skills: ["eleven_add"], title: "Try 3 · Eleven Rule addition" },
        ],
      },
      {
        id: "mod9",
        title: "Mod 9: the digit-sum check",
        blocks: [
          { type: "p", text: "Replace each factor by its digit sum (its value mod 9). Multiply those residues, reduce mod 9, and compare with the answer's digit sum. A mismatch proves an error." },
          { type: "mermaid", chart: "mod9", caption: "The mod-9 cross-check." },
          { type: "stepper", spec: { kind: "mod9", skill: "mod9", a: 123, b: 45, claimed: 5535 }, caption: "A correct product passes." },
          { type: "try", spec: { kind: "mod9", skill: "mod9", a: 62, b: 38, claimed: 2357 }, prompt: "Does the claimed product pass the mod-9 check? Answer pass or fail." },
          { type: "checkpoint", skills: ["mod9"], title: "Try 3 · mod 9" },
        ],
      },
      {
        id: "mod9-limits",
        title: "What mod 9 cannot see",
        blocks: [
          { type: "p", text: "Mod 9 cannot see a transposition, because swapped digits keep the same digit sum. It also cannot see an error of exactly 9. Use it as a filter that catches most slips, not as a proof." },
          { type: "stepper", spec: { kind: "mod9", skill: "mod9", a: 12, b: 34, claimed: 480 }, caption: "480 is a transposition of 408, and it passes." },
          { type: "callout", tone: "warn", text: "A pass does not prove the answer is right. A fail always proves it is wrong." },
          { type: "checkpoint", skills: ["mod9"], title: "Try 3 · mod 9 limits" },
        ],
      },
    ],
  },
  {
    id: "stage3",
    title: "Stage 3 · Two-finger multiplication (UT)",
    blurb: "Multi-digit products in one line, column by column.",
    sections: [
      {
        id: "outside-inside",
        title: "Outside and inside pairs",
        blocks: [
          { type: "p", text: "For each output column, take every digit pair whose positions add up to that column. Start with the outside pair and move inside. Sum the pair products and add the carry. Write the units digit and carry the tens left." },
          { type: "mermaid", chart: "ut", caption: "One UT column." },
          { type: "stepper", spec: { kind: "ut", skill: "ut_2x2", a: 23, b: 45 }, caption: "23 × 45 in two-digit windows." },
          { type: "try", spec: { kind: "ut", skill: "ut_2x2", a: 67, b: 38 } },
          { type: "checkpoint", skills: ["ut_2x2"], title: "Try 3 · UT 2×2" },
        ],
      },
      {
        id: "ramp-3x2",
        title: "The 3×2 ramp",
        blocks: [
          { type: "p", text: "A three-digit number times a two-digit number has four windows. The pair count per column grows by one, so write each column's pairs before adding them." },
          { type: "stepper", spec: { kind: "ut", skill: "ut_3x2", a: 512, b: 34 } },
          { type: "try", spec: { kind: "ut", skill: "ut_3x2", a: 738, b: 56 } },
          { type: "checkpoint", skills: ["ut_3x2"], title: "Try 3 · UT 3×2" },
        ],
      },
      {
        id: "ramp-4x3",
        title: "The 4×3 ramp",
        blocks: [
          { type: "p", text: "The 4×3 case is the full sweep. Keep the pairs for each column in a list. If the list is wrong, the answer will fail the mod-9 check, so run that check on every long product." },
          { type: "stepper", spec: { kind: "ut", skill: "ut_4x3", a: 4827, b: 396 } },
          { type: "try", spec: { kind: "ut", skill: "ut_4x3", a: 1984, b: 257 } },
          { type: "checkpoint", skills: ["ut_4x3"], title: "Try 3 · UT 4×3" },
        ],
      },
    ],
  },
  {
    id: "stage4",
    title: "Stage 4 · Division and squares",
    blurb: "Working figures for division, and the (a+b)² split for squares.",
    sections: [
      {
        id: "working-figure",
        title: "Working-figure division by one digit",
        blocks: [
          { type: "p", text: "Bring down one dividend digit at a time. The working figure is the remainder from the last step times 10, plus the new digit. Ask how many times the divisor fits in it. That count is the quotient digit, and what is left is the next remainder." },
          { type: "stepper", spec: { kind: "div", skill: "div_1digit", dividend: 8413, divisor: 7 } },
          { type: "try", spec: { kind: "div", skill: "div_1digit", dividend: 5000, divisor: 9 }, prompt: "Enter the quotient and the remainder, for example: 555 r 5" },
          { type: "checkpoint", skills: ["div_1digit"], title: "Try 3 · division" },
        ],
      },
      {
        id: "nt-check",
        title: "The NT check (counting multiples)",
        blocks: [
          { type: "p", text: "After each step, check quotient × divisor + remainder = working figure. If it fails, the step is wrong. This is the NT check, and it is built into every division step in this app." },
          { type: "callout", tone: "tip", text: "Count the divisor's multiples up to the working figure. That is the quotient digit." },
          { type: "try", spec: { kind: "div", skill: "div_1digit", dividend: 4096, divisor: 5 }, prompt: "Practice the NT check: quotient and remainder for 4096 ÷ 5." },
          { type: "checkpoint", skills: ["div_1digit"], title: "Try 3 · NT check" },
        ],
      },
      {
        id: "squares",
        title: "Squares: the (a + b)² split",
        blocks: [
          { type: "p", text: "Split a two-digit number n = 10a + b. Then n² = 100a² + 20ab + b². Write the three parts, then add them." },
          { type: "stepper", spec: { kind: "square", skill: "square", a: 47 } },
          { type: "try", spec: { kind: "square", skill: "square", a: 83 } },
          { type: "checkpoint", skills: ["square"], title: "Try 3 · squares" },
        ],
      },
      {
        id: "square-ends-5",
        title: "Squares ending in 5",
        blocks: [
          { type: "p", text: "If n = 10t + 5, then n² = t(t + 1) × 100 + 25. Multiply the tens digit by the next number, write two zeros, then append 25." },
          { type: "stepper", spec: { kind: "square", skill: "square", a: 75 } },
          { type: "try", spec: { kind: "square", skill: "square", a: 65 } },
          { type: "checkpoint", skills: ["square"], title: "Try 3 · squares ending in 5" },
        ],
      },
    ],
  },
  {
    id: "stage5",
    title: "Stage 5 · Hybrid shortcuts",
    blurb: "Factor, complement, and read the answer left to right.",
    sections: [
      {
        id: "factor-25",
        title: "×25 and ×125 by factoring",
        blocks: [
          { type: "p", text: "×25 is ÷4 then ×100. Write the quotient and remainder of n ÷ 4. The answer is the quotient × 100 plus the remainder × 25. ×125 works the same way with ÷8 and ×1000." },
          { type: "mermaid", chart: "factor", caption: "Factoring ×25 and ×125." },
          { type: "stepper", spec: { kind: "mulk", skill: "x25", a: 1234 } },
          { type: "try", spec: { kind: "mulk", skill: "x25", a: 87 } },
          { type: "stepper", spec: { kind: "mulk", skill: "x125", a: 3457 }, caption: "×125 via ÷8 × 1000." },
          { type: "try", spec: { kind: "mulk", skill: "x125", a: 213 } },
          { type: "checkpoint", skills: ["x25", "x125"], title: "Try 3 · factoring" },
        ],
      },
      {
        id: "complements",
        title: "Complements to 100 and 1000",
        blocks: [
          { type: "p", text: "The complement 10ᵏ − x is written digit by digit. The last non-zero digit becomes 10 − d. Each digit to its left becomes 9 − d. Zeros to the right stay zero." },
          { type: "mermaid", chart: "complement", caption: "The complement digit rule." },
          { type: "stepper", spec: { kind: "complement", skill: "complement", x: 37, digits: 2 } },
          { type: "try", spec: { kind: "complement", skill: "complement", x: 486, digits: 3 } },
          { type: "checkpoint", skills: ["complement"], title: "Try 3 · complements" },
        ],
      },
      {
        id: "zero-pen",
        title: "Zero-pen readout (answering without writing)",
        blocks: [
          { type: "p", text: "The goal of Stage 5 is to write nothing. Build the answer from the left: the leading digits first, and the carry is decided as you go. Use the factoring and complement shortcuts above to know the leading digits before you write them." },
          { type: "callout", tone: "tip", text: "Practice with the Practice tab's ×25, ×125, and complement drills. Speed comes later, once every step is correct." },
          { type: "try", spec: { kind: "mulk", skill: "x25", a: 44 }, prompt: "Zero-pen target: 44 × 25, read the digits left to right." },
          { type: "checkpoint", skills: ["x25"], title: "Try 3 · zero-pen" },
        ],
      },
    ],
  },
  {
    id: "errors",
    title: "Errors and remediation",
    blurb: "What each error tag means, and the diagram that fixes it.",
    sections: [
      {
        id: "error-guide",
        title: "The six error tags",
        blocks: [
          { type: "list", items: ERROR_GUIDE.map((e) => `${e.label}: ${e.meaning} Fix: ${e.fix}`) },
          { type: "try", spec: { kind: "mod9", skill: "mod9", a: 47, b: 26, claimed: 1222 }, prompt: "Diagnose: does this claimed product pass the mod-9 check? If not, the digit sums do not match." },
          { type: "checkpoint", skills: ["mod9"], title: "Try 3 · error tags" },
        ],
      },
      {
        id: "remediation-router",
        title: "Which diagram to open",
        blocks: [
          { type: "p", text: "When a drill is wrong, the app picks the diagram for its error tag. Use the router to see the path, then the tier diagrams for the exact column rule." },
          { type: "mermaid", chart: "remediation", caption: "The remediation router." },
          { type: "mermaid", chart: "tier12", caption: "Tier 1 and Tier 2 micro-diagrams." },
          { type: "mermaid", chart: "tier3", caption: "Tier 3 micro-diagrams." },
        ],
      },
    ],
  },
  {
    id: "assessment",
    title: "Foundations check",
    blurb: `A ${FOUNDATIONS_ITEMS}-question check on the Stage 1 rules. Pass mark ${Math.ceil(FOUNDATIONS_PASS * FOUNDATIONS_ITEMS)} of ${FOUNDATIONS_ITEMS}; you can retry with a new set.`,
    sections: [
      {
        id: "foundations-check",
        title: `Foundations check (${FOUNDATIONS_ITEMS} questions, pass at ${Math.ceil(FOUNDATIONS_PASS * FOUNDATIONS_ITEMS)} of ${FOUNDATIONS_ITEMS})`,
        blocks: [
          { type: "p", text: "This check covers the rules in Stage 1. It opens Stage 1 when you pass. You can retry with a new set as often as you like." },
          { type: "foundations-check" },
        ],
      },
    ],
  },
];

export function findSection(moduleId: string, sectionId: string) {
  const m = LEARN_MODULES.find((x) => x.id === moduleId);
  const s = m?.sections.find((x) => x.id === sectionId);
  return m && s ? { module: m, section: s } : null;
}
