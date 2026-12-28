# Plan & Open Questions — Mental Math Atelier

Status (historical): this was the Phase 0–5 plan. Phases 0–5 are now built (skill model v2, Learn 9 modules, Practice, Report). Current state: `docs/memory/session-context.md` and `docs/architecture.md`. Open: browser verification and the agent review findings.

## 1. What the folder contains (scan, 2026-12-28)

| Path | Content | Notes |
| :--- | :--- | :--- |
| `CLAUDE.md` | Full build spec (≈6 sections) | Sections 2 and 3 repeat the same plugin diagram; §4 gives two different localStorage keys |
| `docs/architecture.md` | Architecture stub | Hook tap table is collapsed into one run-on line |
| `docs/memory/session-context.md` | Session state | Claims to sync `data/user-state.json`, which does not exist |
| `.claude/skills/{doc-updater,memory-management,token-management}/SKILL.md` | The three mandatory skills | Doc-updater names `docs/stages-matrix.md` and `data/README.md`, neither exists |

Not present yet: `src/`, `data/`, `tests/`, `package.json`, any git repo. This is a spec-only folder; nothing is built.

## 2. Discrepancies I found (need your call)

1. **localStorage key.** CLAUDE.md §4 says both `trachtenberg_studio_v1` and `uppbuilder_trachtenberg_v1`. Since the app is standalone, **default: `trachtenberg_studio_v1`.**
2. **Stage 1 gate wording.** §2.1 says "≥90% on 5-digit"; §5 says "≥90% accuracy on 5-digit numbers before unlocking next rule." **Default: gate is per rule** (each rule must reach 90% before the next unlocks), and the 90% is measured over the last 20 five-digit drills of that rule.
3. **Stale state file.** `session-context.md` lists learner state (`usr_local`, `x2` unlocked) as synced from a file that does not exist. **Default: I create `data/user-state.json` with exactly those seed values and nothing more.**
4. **Duplicate spec.** Sections 2 and 3 of CLAUDE.md overlap. **Default: leave CLAUDE.md alone** and treat §2 as authoritative. Say if you want it cleaned up.
5. **Missing doc targets.** Doc-updater expects `docs/stages-matrix.md` and `data/README.md`. **Default: create both** in Phase 0.

## 3. Decisions I will make (improvisations, unless you object)

- **Stack:** Next.js (latest stable, App Router, TypeScript, Tailwind), **npm**, Vitest for tests, `mermaid` client-side with an error fallback card.
- **Scope of v1:** the full 3-portion spec, built in phases below. Each phase ends with a working app, not a half-built layer.
- **Spaced repetition:** simple Leitner boxes (5 boxes, intervals 1/2/4/8/16 days). No SM-2.
- **Latency percentile (Portion 3):** percentile of the learner's own median latency against their last 50 drills. No fixed global targets.
- **"Proctored" quiz:** locally means a fixed timer, no hints, no answer edits after submit. No webcam or lockdown.
- **Rule correctness:** every Stage 1–5 formula is tested against true multiplication over random 5-digit inputs plus edge cases (0, 1, 9999, 99999, 10000). The test is the source of truth if the spec formula disagrees with it, and I'll report any such mismatch to you.
- **Hook kernel:** a small typed class (`tap(name, fn)` per hook, with `waterfall`, `bail`, `loop`, `basic` runners). No third-party hook library.
- **Storage:** Route Handlers write JSON under `data/` via temp-file + `rename`. The client mirrors to localStorage and migrates on version mismatch.
- **Deployment:** local only (`npm run dev`). No Vercel config.

## 4. Phased build

**Phase 0 — Scaffold.** Next.js app, dark theme tokens (`#0B0F17` / `#131A26`), 3-tab shell (Learn | Practice | Report), `data/` seed files, `docs/stages-matrix.md`, `data/README.md`, Vitest. Test: app boots, seed files parse.

**Phase 1 — Kernel + Stage 1 + Learn.** `src/core/hookKernel.ts`, `Stage1RulesPlugin` (Tiers 1–3), `JsonStoragePlugin`, `/api/state` route, Learn cards with `0`-prefixed worked 5-digit examples, Mermaid for Stage 1 tiers. Test: every Stage 1 rule matches true multiplication; atomic write survives a simulated crash.

**Phase 2 — Practice for Stages 1–2.** Drill generator (`onDrillGenerate`), `onAnswerValidate` with `errorTag`s, Eleven-Rule tick tracking, `mod 9` check (required from Week 3 or Stage 2), Leitner scheduler, 90% gate. Test: grader classifies known wrong answers to the right `errorTag`.

**Phase 3 — Stage 3 & 4.** UT sweeps (`2×2 → 3×2 → 4×3`), working-figure / NT division, squares `(a+b)²`, `Stage3UtPlugin`, `Stage4DivisionSquaresPlugin`, `ut_pair_window_error` replay. Test: UT and division results match reference arithmetic.

**Phase 4 — Stage 5 + remediation.** `Stage5HybridPlugin` (`×25`, `×125`, complements), `RemediationDiagramPlugin` (`onRemediationSelect`, mapping from §2.6). Test: each `errorTag` routes to its diagram.

**Phase 5 — Report (Portion 3).** Composite Mastery Index (40/25/20/15, weights in one config constant), error heatmap with 3-item replay, adaptive capstone quiz (weighted by `errorCounts`), decay alerts (`>72h` or `<85%` rolling → Portion 2 requeue), diffable attempts in `data/quiz-attempts.json`, JSON/Markdown export. Test: weights sum to 100; a known attempt pair yields the expected deltas.

After every phase: update `docs/architecture.md`, `docs/stages-matrix.md`, `data/README.md`, and `docs/memory/session-context.md` in the same turn, as the skills require.

## 5. Questions for you (answer only where you want to override a default)

1. Localstorage key: keep `trachtenberg_studio_v1`? (default: yes)
2. Stage gate: per rule, or per stage? (default: per rule)
3. May I edit CLAUDE.md to remove the duplicate §3 and fix the two localStorage keys? (default: no, leave it)
4. Should I run `git init` so each phase is a reviewable commit? (default: yes, local only, no remote)
5. Is `usr_local` the only learner for v1, with no accounts? (default: yes)
6. Do you want Stage 4 (division and squares) in v1, or deferred? (default: included in Phase 3)

If you say nothing, I proceed with the defaults in Phase 0 and report back after Phase 0 and Phase 1.
