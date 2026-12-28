# Stages Matrix — Mental Math Atelier

Source of truth: CLAUDE.md §2 and §5, with the ×4 correction below. Status reflects the code in `src/lib/` and `src/plugins/`.

**Gate (all skills):** a skill is mastered when its last 20 drills have ≥ 90% correct (`isMastered` in `src/lib/skills.ts`). Mastery unlocks the next skill in `SKILL_ORDER`.

## Stage 1 — Foundation (right-to-left, leading 0)

Each rule is `k·d = U(d) + 10·T(d)`. Column raw value is `U(own digit) + T(right neighbor n)`. The leading 0 column has only the neighbor term. Engine and formulas: `src/lib/stage1Rules.ts`.

| Tier | Rule | U(d) own term | T(d) passed left | Right | Middle | Leading 0 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | ×2 | 2d | 0 | 2d | 2d + carry | carry |
| 1 | ×11 | d | d | d | d + n + carry | n + carry |
| 1 | ×12 | 2d | d | 2d | 2d + n + carry | n + carry |
| 2 | ×5 | 5·odd(d) | ⌊d/2⌋ | 5·odd(d) | ⌊n/2⌋ + 5·odd(d) + carry | ⌊n/2⌋ + carry |
| 2 | ×6 | d + 5·odd(d) | ⌊d/2⌋ | d + 5·odd(d) | d + ⌊n/2⌋ + 5·odd(d) + carry | ⌊n/2⌋ + carry |
| 2 | ×7 | 2d + 5·odd(d) | ⌊d/2⌋ | 2d + 5·odd(d) | 2d + ⌊n/2⌋ + 5·odd(d) + carry | ⌊n/2⌋ + carry |
| 3 | ×9 | 10 − d | d − 1 | 10 − d | (9 − d) + n + carry | n − 1 + carry |
| 3 | ×8 | 2(10 − d) | d − 2 | 2(10 − d) | 2(9 − d) + n + carry | n − 2 + carry |
| 3 | ×4 | (10 − d) + 5·odd(d) *(corrected)* | ⌊d/2⌋ − 1 | (10 − d) + 5·odd(d) | (9 − d) + ⌊n/2⌋ + 5·odd(d) + carry | ⌊n/2⌋ − 1 + carry |
| 3 | ×3 | 2(10 − d) + 5·odd(d) | ⌊d/2⌋ − 2 | 2(10 − d) + 5·odd(d) | 2(9 − d) + ⌊n/2⌋ + 5·odd(d) + carry | ⌊n/2⌋ − 2 + carry |

**Spec correction:** CLAUDE.md §2.2 and §2.4 give the ×4 own term as `2(10 − d) + 5·odd(d)`. That gives 4×1 = 3, which is wrong. The implemented term is `(10 − d) + 5·odd(d)`, pinned by `tests/stage1Rules.test.ts`. ×3 is unchanged.

Skills: `x2, x11, x12, x5, x6, x7, x9, x8, x4, x3` (drills: 5-digit, `a` in 10000–99999).

## Stage 2 — Verification & Addition
| Skill | Rule | Implementation |
| :--- | :--- | :--- |
| `eleven_add` | Running column sum; tick at ≥ 11; `total = ticks·11 + remainder`. Drills add 2–4 numbers of 3–4 digits | `src/lib/stage2.ts` (`elevenRule`, `addColumns`) |
| `mod9` | Verdict drill: is `claimed = a·b`? Half the items are slips that mod 9 can catch and transpositions it cannot | `mod9Passes` in `src/lib/stage2.ts` |

mod-9 panel: required on product and sum answers (`mul1`, `mulk`, `add`, `ut`, `square`) when the active skill is Stage 2 or higher, or when the learner is in week 3 or later (`weekOf` in `src/lib/state.ts`; the check in `PracticePanel.tsx`, `ErrorModal.tsx` and `Capstone.tsx`). Division uses its own NT check.

## Stage 3 — Multi-digit UT
| Skill | Drill | Status |
| :--- | :--- | :--- |
| `ut_2x2` | 2-digit × 2-digit (10–99 each) | Built |
| `ut_3x2` | 3-digit × 2-digit (100–999 × 10–99) | Built |
| `ut_4x3` | 4-digit × 3-digit (1000–9999 × 100–999) | Built |

Outside/inside pair sweep with carry: `src/lib/utMethod.ts`. A missed pair is tagged `ut_pair_window_error`.

## Stage 4 — Division & Squares
| Skill | Drill | Implementation |
| :--- | :--- | :--- |
| `div_1digit` | Working-figure division by a 2–9 divisor (dividend 100–99999); answer as `q r`, with an NT check per step | `src/lib/division.ts` |
| `square` | Two-digit squares by `(a+b)²` split (n = 10a + b); numbers ending in 5 by the t(t+1)·100 + 25 route (30% of drills) | `src/lib/squares.ts` |

## Stage 5 — Expert Hybrid
| Skill | Rule | Implementation |
| :--- | :--- | :--- |
| `x25` | ×25 as ÷4 × 100 (quotient and remainder parts) | `factorTrick` in `src/lib/stage5.ts` |
| `x125` | ×125 as ÷8 × 1000 | `factorTrick` in `src/lib/stage5.ts` |
| `complement` | `10ᵏ − x` for 2 or 3 digits, digit by digit | `complementDigits` in `src/lib/stage5.ts` |

## Error tags → skills
`TAG_SKILLS` in `src/lib/errorSkills.ts` links each `errorTag` to the skills it targets. The remediation card for each tag is in `src/plugins/remediationPlugin.ts`.

## Diagrams
Mermaid sources live in `src/lib/diagrams.ts` (stage flow, decision map, Tier 1/2/3 micro-diagrams, Eleven Rule, mod 9, UT, factoring, complements, remediation). They render in the Learn portion with a source fallback. Browser check pending (see `docs/architecture.md` §6).
