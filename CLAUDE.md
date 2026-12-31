# CLAUDE.md — Mental Math Atelier (Next.js)

## 1. Project Overview & Target Context
 
Build **Mental Math Atelier**, a standalone dark-mode Next.js learning application developed locally with Claude Code (not tied to `uppbuilder`). Ground the pedagogy in the **Trachtenberg system** (`https://en.wikipedia.org/wiki/Trachtenberg_system`): atomic right-to-left neighbor rules, leading-zero framing (`0413`), Eleven-Rule addition ticks, `mod 9` digit-sum verification, one-line `UT` multi-digit pairing, working-figure/NT division, squares, and hybrid shortcuts—using **local storage**: SQLite for the initial implementation (`data/mma.sqlite`, selected by `MMA_STORE=sqlite`), with the JSON files kept as a read-only archive. A fuller database comes later.

### Three Mandatory App Portions (Sequential Learning Flow)
1. **Portion 1 — Learn (Logic, Components, Illustrations & Diagrams):** Mentoring-stage explanations, `0`-prefixed rule cards, worked 5-digit examples, embedded Mermaid flowcharts (Stages 1–5 + Tier 1/2/3 micro-diagrams), and `errorTag`-mapped remediation diagrams.
2. **Portion 2 — Practice (Hands-On Mentoring Stages 1 → 5):** Interactive drill engine with spaced-repetition scheduling, `mod 9` digit-sum verification, Eleven-Rule tick tracking, UT window sweeps, Stage 4 working-figure/NT division & squares, and Stage 5 hybrid shortcuts.
3. **Portion 3 — Report (Metrics, Quiz & Final Assessment):** Mastery analytics, `errorCounts` diagnostics, 6-week rhythm tracking, proctored/timed stage quiz, composite score, and **Stage 3 Improvisation Enhancements** (Section 5).

---

## 2. Architecture: Plugin Architecture (Intuit Hooks Pattern)
Model the core engine after Intuit's hook-driven plugin architecture (`https://intuit.github.io/hooks/wiki/key-concepts/`), where a host kernel exposes typed extension points (`Basic`, `Waterfall`, `Bail`, `Loop`) and isolated plugins `tap()` into lifecycle events without hardcoding stage logic inside UI components.

- **Host Kernel (`src/core/hookKernel.ts`):** Registers plugins via `apply(kernel)` and dispatches typed hooks:
  - `onDrillGenerate` (`Waterfall`): Allows stage/rule plugins to shape problem parameters.
  - `onAnswerValidate` (`Bail` / `Waterfall`): Runs deterministic grading + `mod 9` checks + `errorTag` classification.
  - `onStateReduce` (`Waterfall`): Merges grading feedback into `userState` and mastery gates.
  - `onRemediationSelect` (`Bail`): Picks the first matching `errorTag` micro-diagram or hint plugin.
  - `onSessionPersist` (`Basic`): Triggers storage writes and Doc Updater hooks.
- **Built-in Plugins:**
  - `Stage1RulesPlugin` (Tier 1 `×2, ×11, ×12`; Tier 2 `×5, ×6, ×7`; Tier 3 `×9, ×8, ×4, ×3`)
  - `Stage2VerificationPlugin` (Eleven Rule ticks + `mod 9` cross-check)
  - `Stage3UtPlugin` (`2×2`, `3×2`, `4×3` outside/inside windows)
  - `Stage4DivisionSquaresPlugin` (working figure, NT division, `(a+b)²`)
  - `Stage5HybridPlugin` (`×25`, `×125`, `100-x` complements)
  - `JsonStoragePlugin` (atomic file read/write + `localStorage` fallback)

  ### 2.1 End-to-End 5-Stage Progression
```mermaid
flowchart LR
    S1["Stage 1: Foundation<br/>Right-to-left neighbor rules<br/>Gate: 90% mastery over the last 20 drills, plus admin-set rules"] --> S2["Stage 2: Verification & Addition<br/>Eleven Rule ticks + mod-9 check<br/>Gate: Check every drill"]
    S2 --> S3["Stage 3: Multi-Digit UT<br/>One-line outside/inside pairs<br/>Ramp: 2x2 -> 3x2 -> 4x3"]
    S3 --> S4["Stage 4: Division & Squares<br/>Working figure, NT, (a+b)^2<br/>Left-to-right readout"]
    S4 --> S5["Stage 5: Expert Hybrid<br/>Zero-pen mental execution<br/>Factoring & complements"]
```

### 2.2 Stage 1 Sub-Tier Decision Map
```mermaid
flowchart TD
    START["Prepend 0 to multiplicand<br/>Current digit d, right neighbor n"] --> T1{"Tier 1: Additive<br/>x2, x11, x12"}
    START --> T2{"Tier 2: Half Neighbor<br/>x5, x6, x7 (floor n/2)"}
    START --> T3{"Tier 3: Subtraction<br/>x9, x8, x4, x3"}

    T1 --> T1_OUT["x2: 2d | x11: d+n | x12: 2d+n"]
    T2 --> T2_ODD{"Is d odd?"}
    T2_ODD -- Yes --> T2_PLUS5["Base + 5 (d is odd, drop .5 on n)"]
    T2_ODD -- No --> T2_EVEN["Base only (drop .5 on n)"]

    T3 --> T3_POS{"Column position"}
    T3_POS -- Rightmost --> T3_R["x9: 10-d | x8: 2(10-d)"]
    T3_POS -- Middle --> T3_M["x9: (9-d)+n | x8: 2(9-d)+n<br/>x4/x3 add floor(n/2) + odd5"]
    T3_POS -- Leading_0 --> T3_L["x9: n-1 | x8: n-2<br/>x4: floor(n/2)-1 | x3: floor(n/2)-2"]
```

### 2.3 Tier 1 & Tier 2 Micro-Diagrams
```mermaid
flowchart LR
    subgraph Tier1["Tier 1 Additive"]
        U2["x2: 2d + carry"] --> U11["x11: d + n + carry"] --> U12["x12: 2d + n + carry"]
    end
    subgraph Tier2["Tier 2 Half Neighbor (floor n/2)"]
        H5["x5: floor(n/2) + odd5 + carry"] --> H6["x6: d + floor(n/2) + odd5 + carry"] --> H7["x7: 2d + floor(n/2) + odd5 + carry"]
    end
```

### 2.4 Tier 3 Subtraction Micro-Diagrams
```mermaid
flowchart LR
    subgraph X9["x9"]
        X9R["10-d"] --> X9M["(9-d)+n+c"] --> X9L["n-1+c"]
    end
    subgraph X8["x8"]
        X8R["2(10-d)"] --> X8M["2(9-d)+n+c"] --> X8L["n-2+c"]
    end
    subgraph X4["x4"]
        X4R["(10-d)+5*"] --> X4M["2(9-d)+floor(n/2)+5*+c"] --> X4L["floor(n/2)-1+c"]
    end
    subgraph X3["x3"]
        X3R["(10-d)+5*"] --> X3M["2(9-d)+floor(n/2)+5*+c"] --> X3L["floor(n/2)-2+c"]
    end
```

### 2.5 Stage 2 Verification & Stage 3 UT Sweep
```mermaid
flowchart TD
    COL["Column sum: running += d"] --> CHK{"running >= 11?"}
    CHK -- Yes --> TICK["ticks += 1; running -= 11"]
    CHK -- No --> NEXT["Next digit"]
    TICK --> NEXT
    NEXT --> MOD9["Check: (mod9(A) * mod9(B)) mod 9 == mod9(Answer)"]
    MOD9 --> UT["Stage 3 UT: R->L outside/inside pairs -> U stays, T carries"]
```

### 2.6 Stages 4–5 Routing & errorTag Remediation Loop
```mermaid
flowchart LR
    ERR["errorTag emitted"] --> MAP{"Remediation Router"}
    MAP -- "missed_odd_plus_5 / halving_remainder_error" --> T2D["Show Tier 2/3 odd-parity & floor(n/2) card"]
    MAP -- "wrong_rule_formula / neighbor_misalignment" --> T3D["Show Tier 3 complement/leading-0 diagram"]
    MAP -- "ut_pair_window_error" --> UTD["Replay 2x2 UT window"]
    MAP -- "digit_sum_mismatch" --> M9D["Run mod-9 drill"]
```


---

## 3. Architecture — merged into §2
The plugin architecture (Intuit Hooks pattern) and its kernel hooks are specified once, in §2 above. Do not duplicate them here.

---

## 4. Tech Stack & Storage Spec
- **Framework:** Next.js (App Router, TypeScript, Tailwind CSS). Light is the default theme on every page (owner decision, 2026-12-31); the dark palette `#0B0F17` / `#131A26` applies when a learner chooses Dark.
- **Diagrams:** Mermaid client renderer with error fallback for all stage, tier, and `errorTag` micro-diagrams.
- Storage: SQLite (`data/mma.sqlite`, initial implementation) behind `MMA_STORE`; JSON files are the archive. Data files other than `user-state.json`, `curriculum-progress.json`, `quiz-attempts.json`, `session-logs.json` are created on demand.
    - Server/dev JSON files under data/ (user-state.json, curriculum-progress.json, quiz-attempts.json, session-logs.json) via atomic temp-file + rename Route Handlers (src/app/api/state/route.ts, src/app/api/report/route.ts).
    - Client mirror: Versioned localStorage adapter (trachtenberg_studio_v1) with schema migration.
- **Persistence:**
  - Primary server/dev store: JSON files under `data/` (`user-state.json`, `curriculum-progress.json`, `quiz-attempts.json`, `session-logs.json`) read/written via Next.js Route Handlers (`src/app/api/state/route.ts`, `src/app/api/report/route.ts`) using temp-file + rename atomic writes.
  - Client mirror: Versioned `localStorage` adapter (`trachtenberg_studio_v1`, same key as above) with schema migration for offline/browser resilience.

---

- **Landing page** is always Light. The app theme (Light, Dark, System) is chosen in Settings and saved on the account. Accounts with no choice are Light.

## 5. Trachtenberg Mentoring Stages & Portion 3 Improvisations Rhythm
- **Stage 1 (Foundation — Right-to-Left with Leading `0`):**
  - Tier 1 (Additive): `×2`, `×11`, `×12`.
  - Tier 2 (Half Neighbor, drop `.5`, `+5` if current digit `d` is odd): `×5`, `×6`, `×7`.
  - Tier 3 (Subtraction & Complements): `×9`, `×8`, `×4`, `×3` (explicitly distinguish `10-d` vs `9-d`, `2×` multipliers, and leading-`0` offsets).
  - Gate: `>= 90%` mastery over the last 20 drills per skill, plus the admin-set per-stage rules in `src/lib/rules.ts`, before unlocking the next skill.
- **Stage 2 (Fast Verification & Addition):** Eleven Rule (tick at `>= 11`, `total = ticks*11 + remainder`) + `mod 9` digit-sum check on every subsequent drill.
- **Stage 3 (General Multi-Digit):** One-line Two-Finger (`UT`) method and moving outside/inside pairs (`2×2` → `3×2` → `4×3`).
- **Stage 4 (Division & Squares):** Working-figure subtraction, NT speed division, and algebraic squaring/roots.
- **Stage 5 (Expert Hybrid):** Zero-pen mental readout, factoring (`×25` as `÷4 ×100`, `×125` as `÷8 ×1000`), and complements.
- **Rhythm:** Weeks 1–2 (10 min/day Stage 1), Week 3 (`mod 9` mandatory), Weeks 4–6 (`UT` ramp `2×2` → `3×2` → `4×3`).

 

## 5.1. Portion 3 Improvisations (After Completing Portions 1 & 2)
Upgrade the final Report stage beyond a static score screen:
1. **Composite Mastery Index:** Weighted score combining accuracy (`40%`), speed/latency percentile (`25%`), `mod 9` verification discipline (`20%`), and zero-hint streak (`15%`).
2. **Error-Heatmap & Hotspot Replay:** Click any `errorTag` (`missed_odd_plus_5`, `halving_remainder_error`, `ut_pair_window_error`, etc.) to open its Tier 3 Mermaid micro-diagram and launch a 3-item targeted quiz.
3. **Adaptive Capstone Quiz:** Mixed-stage exam that weights questions toward the learner's highest `errorCounts` and exports a JSON/Markdown report snapshot.
4. **Regression & Decay Alerts:** Flag rules not practiced in `> 72h` or below `85%` rolling accuracy for automatic Portion 2 re-queueing.
5. **Diffable Attempt History:** Compare latest quiz vs. previous attempt (`deltaAccuracy`, `deltaMedianSec`, resolved `errorTags`) persisted in `data/quiz-attempts.json`.

---

## 6. Mandatory Claude Skills (Active at ALL Stages)
Claude Code must execute these three skills at **every** stage (Portions 1, 2, 3 and every hook/plugin milestone):
1. **Token Management Skill:** Keep context lean—read only targeted files/diffs, summarize completed stages into compact state notes, avoid pasting full JSON dumps when schemas are unchanged, and batch independent edits/searches.
2. **Memory Management Skill:** Maintain concise durable facts in `docs/memory/session-context.md` (active stage, unlocked rules, open `errorTags`, architectural decisions) and sync with `data/user-state.json` without inventing unverified state.
3. **Doc Updater Skill:** After every feature, schema, plugin, or quiz change, update `docs/architecture.md`, `docs/stages-matrix.md`, `data/README.md`, and `docs/database/` (plus relevant Mermaid diagrams) in the same turn so docs never drift from code.

---

## 7. Suggested Repository Layout
```text
src/
  app/
    page.tsx                  # 3-portion workspace (Learn | Practice | Report)
    api/state/route.ts        # JSON-file read/write endpoint
    api/report/route.ts       # Quiz submission & metrics persistence
  core/hookKernel.ts          # Intuit Hooks-style kernel
  plugins/                    # Stage 1-5, Verification, Remediation, JsonStorage
  components/                 # LearnCards, MermaidDiagram, DrillCard, ReportSuite
  lib/                        # generators, scheduler, reducer, localStorageAdapter
data/                         # Runtime JSON state + seed templates
docs/                         # Memory notes, architecture, stage matrices
tests/                        # Vitest/Jest suites for all 5 stages + hooks
```


 