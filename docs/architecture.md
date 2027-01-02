# Architecture — Mental Math Atelier

Standalone dark-mode **Next.js 16 (App Router, TypeScript, Tailwind CSS v4)** app. Storage is local JSON files under `data/` (default) or one SQLite file, `data/mma.sqlite`, selected by `MMA_STORE` (§5a), plus a localStorage mirror. The engine follows an **Intuit Hooks-style plugin kernel** (`src/core/hookKernel.ts`). Skill model: schema v2 (see `data/README.md`).

## 1. Workspace (three portions)
1. **Learn** — 9 modules, multi-section (`src/content/learn.ts`): Foundations, Tier 1, Tier 2, Tier 3, Stage 2, Stage 3, Stage 4, Stage 5, Errors. Sections are built from blocks: text, callouts, formulas, lists, Mermaid diagrams, interactive steppers and try-it drills, and checkpoints tied to skills.
2. **Practice** — drill engine (`src/components/practice/PracticePanel.tsx`, `DrillRunner.tsx`): skill selection by unlock order, Leitner review, decay requeue, mod-9 panel, hints, error remediation.
3. **Report** — `ReportSuite`: Composite Mastery Index (`reportScoring.ts`: accuracy 40%, speed 25%, mod-9 discipline 20%, zero-hint streak 15%), error heatmap with hotspot replay (`ErrorModal`), adaptive capstone quiz (`Capstone`), decay alerts, attempt history and snapshot export (`exportReport.ts`).

Unlocking is driven by mastery in Practice (§4), not by reading Learn.

## 2. Plugin kernel
```mermaid
flowchart LR
    UI["Next.js UI<br/>(Learn | Practice | Report)"] --> K["HookKernel<br/>(src/core/hookKernel.ts)"]
    K --> S["Stage 1–5 plugins<br/>generate + grade"]
    K --> R["RemediationDiagramPlugin"]
    K --> SR["StateReducerPlugin<br/>(Leitner, gates, unlocks)"]
    K --> J["JsonStoragePlugin<br/>(server only)"]
```

`createStudioKernel()` (`src/core/studio.ts`) is the client kernel and has no persistence. `src/lib/userDataStore.ts` builds a server kernel with `JsonStoragePlugin` for `onSessionPersist` (JSON store only). `/api/report` does not use the kernel.

### Hook tap table
| Hook | Kind | Taps (plugin) | Purpose |
| :--- | :--- | :--- | :--- |
| `onDrillGenerate` | Waterfall | Stage1–5 plugins (`stagePlugin`) | Validates generated specs of the plugin's own kinds (`validateSpec`) |
| `onAnswerValidate` | Bail | Stage1–5 plugins | Grades the answer (`gradeAnswer`) and assigns an `errorTag` for its kinds |
| `onRemediationSelect` | Bail | `RemediationDiagramPlugin` | Maps each `errorTag` to a remediation card and diagram |
| `onStateReduce` | Waterfall | `StateReducerPlugin` | Merges a graded answer into `LearnerState`: Leitner box, 20-drill window, unlocks, `openErrorTags`, zero-hint streak, latency |
| `onSessionPersist` | Basic | `JsonStoragePlugin` | Atomic write of `data/user-state.json` (server only) |
| `onLearnerLoop` | Loop | none | Kernel support only (cap 100 iterations) |

Stage plugins by kind: Stage 1 `mul1`; Stage 2 `add`, `mod9`; Stage 3 `ut`; Stage 4 `div`, `square`; Stage 5 `mulk`, `complement`.

`submitAnswer` (`src/core/studio.ts`) is the single answer pipeline: `onAnswerValidate` → `onRemediationSelect` (if an `errorTag` is set) → `onStateReduce`.

## 3. Module map
| Path | Role |
| :--- | :--- |
| `src/core/hookKernel.ts` | Typed kernel: `basic`, `waterfall`, `bail`, `loop` dispatch |
| `src/core/studio.ts` | Client kernel factory and `submitAnswer` pipeline |
| `src/core/types.ts` | `DrillSpec`, `AnswerInput`, `Grade`, `ErrorTag`, `RemediationCard`, `LearnerState` |
| `src/lib/skills.ts` | `SKILL_ORDER`, `SKILL_STAGE`, labels, mastery/decay constants, `SkillProgress` |
| `src/lib/state.ts` | `initialState`, `weekOf`, `activeSkillFor`, `decayAlerts` |
| `src/lib/progress.ts` | `reduceProgress` (state reducer core) |
| `src/lib/session.ts` | `selectNext`: decay requeue → Leitner review (every 3rd item) → active skill |
| `src/lib/migrate.ts` | Schema migration v1 (rule-only) → v2 (skill model) |
| `src/lib/drillGen.ts`, `validateSpec.ts`, `grading.ts`, `prompt.ts` | Generation, validation, grading, prompt text and mod-9 panel rules |
| `src/lib/stage1Rules.ts` | Stage 1 rule table and right-to-left engine |
| `src/lib/stage2.ts`, `utMethod.ts`, `division.ts`, `squares.ts`, `stage5.ts` | Eleven Rule, mod 9, UT, NT division, squares, ×25/×125, complements |
| `src/lib/errorSkills.ts` | `TAG_SKILLS`: which skills each `errorTag` points at (heatmap and capstone weighting) |
| `src/lib/reportScoring.ts`, `exportReport.ts` | Composite index, attempt summaries and deltas, snapshot export |
| `src/lib/diagrams.ts`, `traceSteps.ts` | Mermaid sources and worked-trace steps |
| `src/lib/atomicJson.ts`, `validateState.ts`, `localStorageAdapter.ts`, `apiPaths.ts` | Atomic writer, state validation, localStorage mirror (`trachtenberg_studio_v1`), file paths |
| `src/content/learn.ts` | Learn modules and sections |
| `src/lib/db/` | SQLite layer: `connection.ts` (one connection, pragmas, `MMA_STORE` flag), `migrate.ts` (runner, backups), `migrations/001`–`007` (`.sql`), `repositories/` (the only code that runs SQL), `importJson.ts` (one-off cut-over), `errors.ts`, `refData.ts` |
| `src/lib/userDataStore.ts` | Per-learner state, attempts and drill log: JSON files or SQLite, chosen by the flag |
| `src/lib/auth/` | Accounts and sessions: `userStore.ts` (sign-up, approval, roles, demo users, social identities), `sessions.ts`, `guard.ts` (route guards), `rateLimit.ts`, `password.ts`, `oauthConfig.ts`, `oauthProviders.ts`, `oauthState.ts` |
| `src/lib/rules.ts`, `rulesStore.ts` | Level gate rules (pure) and the global `data/rules.json` store |
| `src/lib/path.ts`, `pathStore.ts` | Learning path (pure) and the global `data/path.json` store |
| `src/lib/demoAccess.ts`, `demoAccessStore.ts`, `demoStore.ts` | Demo section switches (pure), their file store, and per-visit demo accounts |
| `src/lib/messageStore.ts`, `adminView.ts` | Admin messages (`data/messages.json`) and the admin message form rules |
| `src/plugins/` | Kernel plugins: `stagePlugin.ts` (stages 1–5 wrapper), `stateReducerPlugin.ts`, `remediationPlugin.ts`, `jsonStoragePlugin.ts` |
| `src/app/api/state/route.ts` | `GET` / `PUT` learner state (§5) |
| `src/app/api/report/route.ts` | `GET` / `POST` attempts and drill log (§5) |
| `src/components/StudioProvider.tsx` | Client state, hydration, PUT on commit, drill log POST |

## 4. Skill order and stage map
`SKILL_ORDER` (unlock sequence; the next skill unlocks when the previous reaches the mastery gate):

`x2 → x11 → x12 → x5 → x6 → x7 → x9 → x8 → x4 → x3 → eleven_add → mod9 → ut_2x2 → ut_3x2 → ut_4x3 → div_1digit → square → x25 → x125 → complement`

Stage 1 = the ten rules; Stage 2 = `eleven_add`, `mod9`; Stage 3 = UT ramp; Stage 4 = `div_1digit`, `square`; Stage 5 = `x25`, `x125`, `complement`. Full formulas: `docs/stages-matrix.md`.

Mastery gate: `isMastered` = at least 20 recorded drills in the skill's `last20` window with ≥ 90% correct.

## 5. Storage and API
- Server JSON under `data/` (see `data/README.md`). All JSON writes use `writeJsonAtomic` (temp file, fsync, rename). This stays the default store until the cut-over is approved.

### 5a. SQLite store (`MMA_STORE=sqlite`)
- One file, `data/mma.sqlite` (git-ignored; `MMA_DB_FILE` overrides it, tests use a temp file). `better-sqlite3` (native, listed in `serverExternalPackages`). Single writer process (decision D7).
- Connection pragmas: `foreign_keys=ON`, `journal_mode=WAL`, `busy_timeout=5000`, `synchronous=NORMAL`, `trusted_schema=OFF`. The file is chmod 0600.
- Migrations: `src/lib/db/migrations/NNN_name.sql`, forward only, applied in order on `getDb()` (first use). Each pending migration first gets a `VACUUM INTO data/backups/<YYYYMMDD-HHMMSS>-before-<NNN>.sqlite` (skipped when no migration was applied yet), checked with `quick_check`. The 14 newest backups are kept (D6). An edited applied migration fails the boot (checksum).
- Migration 007 (assignment tracking) is described in `docs/database/schema-design.md` ("Migration 007_assignment_tracking"). Migrations 001 to 004 are described table by table in `docs/database/schema-design.md` §1 (002 to 004 are the sections titled "Migration 002_rules_path" and so on). Migration 005 (`users.social_only`, `user_identities`) and migration 006 (`users.theme`, demo index) are described in §9 below and in `data/README.md`.
- Repositories (`src/lib/db/repositories/`): users, groups, sessions, rateLimits, learnerState, attempts, sessionLogs, assignments, rulesPath, messages, plus counts and importRuns for the importer. Each write that must stay consistent runs in a transaction.
- Route contracts are unchanged. Routes call `userDataStore`, `userStore`, `sessions`, `rateLimit`, `rulesStore`, `pathStore`, `messageStore`, `assignmentStore`, `demoStore`, which branch on the flag.
- Caps are triggers in SQL (attempts 200, session logs 500, skill history 50, latency 50, messages 200, submissions 20 per assignment, assignments 50 per user). Upload files of deleted submissions are unlinked by `sweepUploads` from `file_tombstones`.
- Cut-over: `importJson(db, { sourceDir })` (see `docs/database/schema-design.md` §5). It reads only, is idempotent by file hash and row id, and rolls back on any reject or reconciliation mismatch.
- First sign-up in sqlite mode (`signUpSqlite`, `userStore.ts`): the first account becomes admin and, in the same transaction, `importJson(db, { sourceDir: dataDir(), legacyOwnerId })` copies the four top-level JSON files (`user-state`, `quiz-attempts`, `session-logs`, `assignments`) into that admin's rows. The import is a savepoint: if it fails, its rows roll back, the account is still created and the error is logged. Later accounts copy nothing.
- One-off runner: `scripts/cutover.run.test.ts` with `scripts/vitest.cutover.config.mts` (steps `snapshot`, `migrate`, `report`, `import`). Not in `package.json`, not part of the test suite.
- Rerun after a failed first sign-up copy: `MMA_CUTOVER_STEP=import npx vitest run --config scripts/vitest.cutover.config.mts`. The step finds the earliest admin, refuses if there is none, calls `importJson(db, { sourceDir: data/, legacyOwnerId })` and prints the `ImportReport`. It never writes or moves the JSON files. Each file is copied once (`import_runs`). The step is manual only and never runs on its own.
- `.env.local` (git-ignored) holds `MMA_STORE=sqlite` for the app. Next reads it at start-up only, so restart the server after changing it.
- Client mirror: localStorage `trachtenberg_studio_v1`, versioned, migrated on read.
- **`GET /api/state`** returns the learner state (404 if no file; migrates v1 on read and writes it back once; 422 if the schema is unknown).
- **`PUT /api/state`** validates with `validateLearnerState` (400 bad JSON, 422 bad shape), then persists through `onSessionPersist`.
- **`GET /api/report`** returns `{ schemaVersion, attempts[] }` from `quiz-attempts.json`.
- **`POST /api/report`** with `kind: "quiz"` (1–50 valid items) recomputes the summary and deltas server-side, appends it (max 200 kept), and returns it. With `kind: "drill"` it appends one entry to `session-logs.json` (max 500 kept). Any other `kind` returns 422.

## 6. Open items
- **Browser verification pending:** the Learn Mermaid diagrams (client render and error fallback), the Practice flow, the Report screens and the hotspot replay have not been checked in a browser. Build and unit tests are the only verification so far.
- The Stage 5 `×25`/`×125` and complement views are not browser-checked.
- `data/curriculum-progress.json` is a seed that no code reads yet.

## 7. Features added in the latest iteration
- **Column-entry mode** (Stage 1 drills): `src/lib/columnEntry.ts`, `src/components/practice/ColumnEntry.tsx`. The learner types each output digit right to left. A wrong digit shows the column formula and can be retried.
- **Mistake diagnosis:** after a wrong Stage 1 answer, the learner picks the column that went wrong. `src/lib/diagnosis.ts`, `src/components/practice/MistakeDiagnosis.tsx`. This is a learning aid and changes no progress.
- **Daily plan:** `src/lib/dailyPlan.ts`, `src/components/practice/DailyPlan.tsx`. Shows today's items, requeued and due skills, and the week-3 mod-9 reminder.
- **Timed sprint:** `src/lib/sprint.ts`, `src/components/practice/Sprint.tsx`. 60 seconds, no hints, saved as a quiz attempt. Progress is not changed.
- **Stuck gate:** `stuckSkills` in `src/lib/state.ts` (40+ drills under 90%). The card appears in Practice and unlocks nothing.
- **Progress chart:** `src/lib/progressSeries.ts`, `src/components/report/ProgressChart.tsx`. Weekly accuracy from saved attempts.
- **Printable worksheets:** `src/lib/worksheet.ts`, `src/lib/worksheetPdf.ts`, `src/components/report/Worksheet.tsx`. Print view (`@media print` in globals.css) and PDF download. New dependency: `pdf-lib` 1.17.1.
- **Diagrams in Learn:** the five-stage flow (Foundations) and the Stage 1 decision map (leading-zero section).

## 8. Assignments
- **Feature:** a learner-facing homework cycle. Generate an assignment at the current level, print or download it, complete it on paper, type the answers and optionally upload a photo or PDF, then get graded. The teacher writes notes per wrong item. Report tracks the results.
- **Level rule:** `assignmentLevel` is the highest unlocked stage. `assignmentSkills` takes the unlocked skills at that stage plus unlocked skills linked to open error tags. The panel shows both.
- **Answer-hiding rule:** the learner sheet (`learnerSheet` in `src/lib/assignmentView.ts`) has prompts only. The on-screen sheet and the print view never render an answer. Expected answers and per-item results appear only in the submit response, or after a submission exists. `GET /api/assignments` removes item answers (`publicAssignment` in `src/lib/assignmentHttp.ts`). The admin answer key is `GET /api/assignments/[id]/key` (admin only). The PDF answer key is added only when the "Include teacher answer key" toggle is on (default off). That toggle builds the PDF from the list data, which no longer has answers, so the key may print empty. Not verified in a browser.
- **Files:**
  - Pure: `src/lib/assignments.ts` (build and grade), `src/lib/assignmentTypes.ts`, `src/lib/assignmentView.ts` (learner sheet, PDF mapping, percent series, review count, error labels).
  - Server: `src/lib/assignmentStore.ts` (JSON file, serialized writes), `src/lib/assignmentUpload.ts` (uploads), `src/lib/assignmentHttp.ts` (errors, parsing, public shape).
  - UI: `src/components/assignments/AssignmentsPanel.tsx` (list, generate, sheet, print and PDF), `SubmissionPanel.tsx` (answer form, read-only result), `TeacherReview.tsx` (notes). Report: `src/components/report/AssignmentTracking.tsx`, shown in `ReportSuite`.
  - PDF: `buildWorksheetPdf` and `downloadWorksheetPdf` (`src/lib/worksheetPdf.ts`), reused with `assignmentWorksheet`.
- **Routes:**
  - `GET /api/assignments`: `{ assignments: [{ ...assignment, submissions }] }`. Each submission has `hasUpload`, not the file name.
  - `POST /api/assignments` with `{ action: "generate", count?, seed? }`: admin only (learners and demo visitors get 403; learners receive assignments, they do not create them). Returns the assignment (200). Refused with 409 while the caller has an open assignment (no submission yet).
  - `POST /api/assignments/{id}/submissions` (multipart): `answers` JSON array of `{ n, submitted }`, optional `file` (JPEG, PNG or PDF, 5 MB). Returns 201 with the graded submission.
  - `PATCH /api/assignments/{id}/submissions/{sid}/review`: `{ overall (≤1000), items: { [n]: note (≤500) } }`. Sets status to `reviewed`.
  - `GET /api/assignments/{id}/submissions/{sid}/file`: the uploaded file.
- **Admin management (`AssignmentsView.tsx`, tab "Assignments" in the admin console):** Templates, Create and assign, Learner status, Trends. All routes use `requireAdmin` and work on both stores:
  - `GET /api/admin/assignments`: every learner's assignments with status `open | submitted | reviewed`. Filters `status`, `learnerId`, `templateId`, `stage`, `skill`, `tier`, `page`, `pageSize` (≤100). Bad or unknown `learnerId` gives 404; bad filters give 422 with `fields`.
  - `GET /api/admin/assignments/templates`: the bank with `timesUsed`; `?id=` returns one template with its items and answers.
  - `POST /api/admin/assignments/assign` `{ learnerId, templateId?, replace?, schedule? }`: 201 with `nextDue`. No `templateId` means the system picks from the learner's level. An open assignment gives 409 unless `replace` is true (replace removes only open assignments with no submission).
  - `GET /api/admin/assignments/trends`: completion rate, average time and score, by skill and by template. Averages stay hidden under 3 completed assignments (`MIN_TREND_SAMPLE`).
  - Helpers: `src/lib/adminAssignments.ts`, `assignNext` in `src/lib/assignmentStore.ts`, `summarizeTrends` in `src/lib/assignmentTracking.ts`, `nextPeriodStart` in `src/lib/assignmentSchedule.ts`. The chosen schedule is not stored (BUG-011): it shapes only that assignment's `periodKey` and the next-due date.
- **Tracking (migration 007):** assignments may carry `templateId`, `periodKey`, `tier`, `startedAt`; submissions carry `durationSec`. `POST /api/assignments/{id}/start` sets `startedAt` once (first open wins) and returns `{ startedAt }`; demo visitors get 403. The server computes `durationSec` from `startedAt` at submit. Template history: table `assignment_template_history` (SQLite) or `templateHistory` in the JSON file, read for the six-month window. The cap of 50 assignments is unchanged; history is not capped. Pure helpers: `src/lib/assignmentTracking.ts`.
- **Storage:** `data/assignments.json` (schemaVersion 1; at most 50 assignments, 20 submissions each). Uploads go to `data/uploads/` under random names. That folder is git-ignored, and dropped submissions delete their files.
- **Tests:** `tests/assignmentView.test.ts` (learner sheet has no answer field). The route and store tests are in `tests/assignments.test.ts`, `tests/assignmentStore.test.ts` and `tests/assignmentUpload.test.ts`.
- **Not browser-verified:** the file input and multipart upload flow, and the print layout.

## 9. Accounts and landing
- **Flow:** landing (`/`, public) → "Sign up" or "Sign in" → signed-in shell → Settings. "See the levels" opens the five-stage cards with a sign-up call to action.
- **Auth state:** `src/components/auth/AuthProvider.tsx` calls `GET /api/auth/me` once and exposes `{ user, status: "loading" | "anonymous" | "signedIn", refresh, signOut }`.
- **Gate:** `src/app/page.tsx` shows public views while signed out. `StudioProvider` (and so `GET /api/state`) mounts only when `status` is `signedIn`. A 401 from `/api/state` shows "Sign in to save progress" and keeps the browser copy.
- **Default tab:** Learn, opened at the module for the learner's stage. The stage is the highest unlocked skill's stage (same rule as `assignmentLevel`, inlined in `page.tsx` because `assignments.ts` imports `node:crypto`).
- **Landing motion (UI skills):** all effects are CSS in `src/app/globals.css`; no animation library. `landing-glass` (frosted panels over the colour washes on `.landing-page`), `landing-reveal` (scroll-driven fade via `animation-timeline: view()`, visible by default where unsupported), `landing-mask`/`landing-word` (kinetic tagline), `landing-tilt` (mouse-only 3D tilt on the hero illustration, angles from `src/lib/tilt.ts`), and `.btn` press feedback (`scale(0.97)`). Every effect is removed under `prefers-reduced-motion: reduce`. The landing views are always light, so the glass rule is light-only.
- **Layout components (all-pages pass):** `src/components/ui/Bento.tsx` (`Bento` grid: 1 column on phones, 6 from md; `BentoCard` with a `span` from `src/lib/bento.ts`), `src/components/ui/Collapsible.tsx` (native `<details>` for secondary content). Used on Report (composite and mastery side by side, attempt history folded), Settings (appearance and account side by side, field explanations folded), Assignments (sticky list beside the detail on lg), the app header (active skill and next unlock folded; sync status always visible), Learn (sticky outline) and Help (tighter spacing). Learn section navigation is a sticky card at the foot of the lesson. Admin message composer and assignment form fold behind a `Collapsible` (closed by default). Not applied: Inbox (kept open so unread messages are visible; no unread count is available to the summary), automations editor (also the edit view for rules), Admin views beyond those.
- **Design rules (signed-in app, 2027-01-01):** one content card, `.card` in `src/app/globals.css` (panel colour, 1px border, 1rem radius; padding is the Tailwind class `p-5`). Glass (`.surface-glass`) is only for floating elements: the admin sidebar. Page titles are `text-xl font-semibold`, section titles `text-lg font-semibold`. Every tab sits in a full-width container (`w-full max-w-7xl`) under one header: tabs and account actions on one row, then a single status bar (stage and sync). The landing and levels pages keep their own light treatment (`landing-*`). Admin stat figures sit in one row of four from md.
- **Learn outline and header (redesign):** the outline is the "Your path" card (`src/components/learn/CourseOutline.tsx`): overall progress bar, a status mark per module (✓ complete, ● current, ○ open, lock for locked), lessons nested under their module. Below lg it folds behind a disclosure labelled with the current section. The lesson header (`LearnHub.tsx`) is a card: module label, title, blurb, chips for lesson and progress, and "See your stage map" at the top right.
- **Practice and Learn layout:** on Practice the drill is first in the DOM, so on phones it follows the daily plan strip instead of the side panels; on lg the drill stays in the right column and the skill card on the left. Unlocked skills fold behind a `Collapsible`; plan details fold behind a disclosure. The Learn bottom navigation is one row of previous and next buttons on phones, with the lesson counter for screen readers only below sm.
- **Open tab in the URL:** the selected portion is kept in the hash (`#learn`, `#practice`, ... `#admin`) in `src/app/page.tsx`. A reload or a shared link reopens the same tab; an unknown hash falls back to Learn, and a hash for a tab the learner cannot open (Admin, or a locked demo section) shows the usual locked or empty state.
- **Scroll reduction:** the stage and sync status sit in the tab row on desktop (one header row, stacked on phones). Level rules lay out five fields in three columns on lg. Settings puts Messages under Account in the top grid. Help guides fold to their title and step count, and reference sections (sync messages, locked, demo, accounts, troubleshooting, glossary, keyboard) fold behind "Show details" under their headings.
- **Phone layout (Settings and Practice):** profile fields pair up in two columns (Study level spans full width on phones); the appearance options sit in three columns; the account rows and the drill's empty panel and skill stats are tighter; notification banners use smaller padding below sm.
- **Forms:** `SignUpForm.tsx` and `SignInForm.tsx` use `src/lib/profileForm.ts` for immediate checks. Every form submit button is `src/components/ui/SubmitButton.tsx`: it keeps its width while busy, with a spinner and the busy label (styles `submit-morph` / `submit-spinner` in `globals.css`). The server's `fields` map is shown next to each input and wins. `ProfileFields.tsx` is shared with Settings.
- **Settings:** `src/components/settings/SettingsPanel.tsx` PATCHes `/api/auth/me` with `{ name, profile }`. Email and role are read-only.
- **Storage:** JSON mode keeps accounts in `data/users.json` and sessions in `data/sessions.json`. SQLite mode keeps them in the `users`, `sessions` and `user_identities` tables (see `data/README.md`).
- **Approved admins:** `ADMIN_EMAILS` (comma-separated) makes a matching sign-up an approved admin. When it is empty, the first account is the admin. Other sign-ups are `learner` and `pending` until an admin approves them (Approvals view, `PATCH /api/admin/users/[id]`).

### Social sign-in (Google, GitHub)
- **Providers:** Google (OpenID Connect, scope `openid email profile`) and GitHub (`read:user user:email`). Both use PKCE (S256). Apple, Microsoft and Discord are placeholders only.
- **Routes:** `GET /api/auth/oauth/status` (enabled flags, no secrets), `GET /api/auth/oauth/[provider]/start` (sets the `mma_oauth` cookie, 10 minutes, HMAC-signed with `OAUTH_STATE_SECRET`) and `GET /api/auth/oauth/[provider]/callback` (checks state in constant time, exchanges the code, reads the profile, signs in, then redirects to `/`).
- **Config:** `src/lib/auth/oauthConfig.ts` reads only environment variables. A provider is enabled only when both its id and secret are set. `src/lib/auth/oauthProviders.ts` holds the endpoints and profile reads.
- **Account rules** (`signInWithIdentity` in `src/lib/auth/userStore.ts`): match by provider identity first. Never by email: a matching email returns email_in_use. A new social account is `learner` and `pending`, or `admin` and approved if it is the first account. The demo domain is refused. Errors redirect to `/?auth_error=<code>` (`pending`, `rejected`, `unverified`, `denied`, `state`, `email_in_use`, `demo`, `failed`); `SignInForm` shows them through `oauthErrorMessage` in `SocialButtons.tsx`.
- **Passwords:** social-only accounts (`socialOnly`) get a random 64-byte hash nobody holds. Email/password sign-in returns 403 "Sign in with Google or GitHub" for them.
- **Account theme (migration 006):** `users.theme` (`light`, `dark`, `system`). Code default is `light` (`DEFAULT_THEME` in `src/lib/theme.ts`, used for new accounts and for accounts with no stored value). The SQL column default is still `system`, so SQLite rows created before 2026-12-31 keep `system` until a migration changes them (open item, needs DBA review). is saved by `PATCH /api/auth/me { theme }`. Both stores return it on the public user. The browser copy in localStorage `mma_theme` only feeds the pre-paint script. Migration 006 also drops the unique index `users_one_demo`, which allowed only one demo account, and adds the plain index `users_demo_created` for the 24-hour demo cleanup.
- **Storage:** JSON mode keeps `identities` and `socialOnly` on each user. SQLite migration `005_social_sign_in.sql` adds `users.social_only` and table `user_identities` (`PRIMARY KEY (provider, provider_user_id)`).

## 10. Level rules, badges and banners

**Files**
- `src/lib/rules.ts`: pure. `StageRules`, `RulesConfig`, `DEFAULT_RULES`, `validateRules` (throws `RulesError` with field paths such as `stages[2].masteryWindow`), `canAdvance(state, stage, rules)` returning `{ allowed, reasons[] }`.
- `src/lib/rulesStore.ts`: server-only. `loadRules()` reads `data/rules.json` (global) and falls back to `DEFAULT_RULES`.
- `src/lib/progress.ts`: `reduceProgress(ev, rules = DEFAULT_RULES)`. A skill unlocks its successor only when the base 20-drill mastery holds and `canAdvance` passes.
- `src/lib/badges.ts`: `badgesFor(state)`, eight badges at most. `src/lib/banners.ts`: `bannersFor(state, rules, now)`.
- `src/app/api/rules/route.ts`: `GET` (signed-in) and `PUT` (admin, body ≤ 256 KB, atomic write).
- `src/app/api/state/route.ts` (PUT): rejects a save that unlocks a skill whose predecessor fails `canAdvance`, with `422` and the reasons.
- `src/components/progress/BadgesPanel.tsx`, `BannerStack.tsx`: Report and Practice tabs. Banner actions fire a `studio:navigate` event that `page.tsx` handles.

**Rule fields (per stage 1–5)**

| Field | Range | Default | Meaning |
| :--- | :--- | :--- | :--- |
| `masteryThreshold` | 0.5–1 | 0.9 | Rolling accuracy a skill needs. The base 90% still applies, so values below 0.9 do not relax it. |
| `masteryWindow` | 5–50 | 20 | Recent drills the accuracy is measured over. Above 20 needs more stored history (`HISTORY_KEEP` = 50). Below 20 does not relax the base 20-drill rule. |
| `minAttemptsPerSkill` | 1–200 | 20 | Lifetime drills before a skill can pass. The default equals today's behaviour. |
| `modNineMinPercent` | 0–100 | 0 | Mod-9 check rate required. Stage 2 and up, only for mod-9 eligible skills. |
| `maxOpenErrorTagsPerStage` | 0–50 | 50 | Open error count for tags that map to the stage. 50 means no limit. |

**Gate reasons look like:** `x3: 17 of 20 recent drills correct (needs 90%)`, `3 drills short of 20 attempts for x3`, `mod-9 check rate 60% (needs 80%)`, `2 open errors in Stage 2 (max 0)`.

**Who edits:** an admin, in the Admin tab's Rules view (`src/components/admin/RulesView.tsx`), which sends the full `RulesConfig` to `PUT /api/rules`. Rules are global, not per user.

**Scope of the gate:** the reducer checks the skill being advanced from, plus stage-wide mod-9 and error aggregates. `canAdvance` on a whole stage (used for the Practice banner) also re-checks every unlocked skill in that stage.

**Badges (8):** Stage 1–5 complete, Mod-9 habit (≥80% over 20 eligible drills; approximated from lifetime counts), Speed (median under 8 s over the last 10), Zero-hint streak 10. "First drill" and "Comeback" are not included; the limit of 8 was reached.

**Banners:** "Stage N unlocked" (newest unlock starts a stage), "Keep going" (remaining skills in the current stage), "Gate: what is missing" (first reason), decay alerts from `decayAlerts`. Dismissals last for the page session only.

## 11. Demo access

- **Per visitor.** `POST /api/auth/demo` creates one learner account per visit (`demo-<hex>@demo.mental-math.local`, `isDemo: true`, group `demo`) and seeds its data from `demoSeedState`. Demo accounts cannot sign in with a password. Each new demo start (`startDemoVisitor` in `src/lib/demoStore.ts`) removes demo accounts older than 24 hours and the oldest ones beyond 200, with their sessions and data.
- **Switches.** `data/demo-access.json` (`src/lib/demoAccess.ts`, `src/lib/demoAccessStore.ts`) holds `{ schemaVersion: 1, sections: { learn, practice, assignments, report, settings } }`, items: { learn, practice } }`. `items` has one list per section, each optional (missing = every item) and each needing at least one known id. The catalogue is `DEMO_ITEM_CATALOG` in `src/lib/demoAccess.ts`: Learn modules; Practice skills; Assignments `print`, `download`; Report `index`, `skills`, `errors`, `assignments`, `history`; Settings `appearance`, `account`. Defaults: learn and practice on, the rest off. A missing file means the defaults, for both the admin view and the guard (so learn and practice stay open). An unreadable or invalid file closes every demo section for the guard (`demoSectionOpen` returns false).
- **Enforcement.** `requireSection(request, section)` in `src/lib/auth/guard.ts` passes learners and admins, and returns 403 `{ error: "Available after you sign up to the app", section }` for a demo account whose switch is off.

| Section | Gated routes |
|---|---|
| learn | none (client-side content) |
| practice | `GET`/`PUT /api/state`, `POST /api/report` with `kind: "drill"` |
| assignments | `/api/assignments` and its `submissions` and `file` sub-routes |
| report | `GET /api/report`, `POST /api/report` with `kind: "quiz"` |
| settings | `PATCH /api/auth/me` |

Not gated: `GET /api/auth/me`, `GET /api/rules`, `GET /api/path`, `/api/messages`, `GET /api/demo-access`. Admin routes already reject demo accounts because their role is learner.

- **Admin.** `GET`/`PUT /api/admin/demo-access` (admin only, 256 KB cap, strict validation, atomic write). The Admin tab's "Demo access" view (`src/components/admin/DemoAccessView.tsx`) edits the switches.
- **Item filter.** The admin tab (`DemoAccessView.tsx`) shows one card per section with its ticked items. A demo visitor sees only those: `LearnHub` gets `modules`, `PracticePanel` gets `allowedSkills`, `AssignmentsPanel` gets `demoItems`, `ReportSuite` gets `shown`, `SettingsPanel` gets `shown`. This is a display filter for Learn, Practice, Report and Assignments, because their content is public or derived from the learner's own state.
- **Server checks.** Demo visitors are refused assignment submission and file access (`requireSubmitting` in `src/lib/auth/guard.ts`), whatever the switch says. Demo progress saves (`PUT /api/state`) and drill entries (`POST /api/report`, kind `drill`) are refused for any skill not ticked in `items.practice` (`demoItemsFor` in `src/lib/demoAccessStore.ts`). Profile name and details need the Settings `account` item (`PATCH /api/auth/me`, `demoItemShown`).
- **Client.** The signed-in demo reads `GET /api/demo-access`. Sections that are off are greyed (`aria-disabled="true"`, a lock icon, and the text "Available after you sign up to the app" in the panel) and are not mounted. Learners and admins see no greying.

## 12. Leads and automations (migration 009)

- **Leads.** A demo visitor may give a name, email, optional phone, a willingness to join (`now`, `one_month`, `three_months`, `exploring`) and marketing consent before the demo account is created (`POST /api/auth/demo` with a JSON body). Validation is pure in `src/lib/leads.ts` (`validateLead`, `validateRule`, `LeadError`); the body is validated before any account is made. Rows go to SQLite table `leads` only (`MMA_STORE=sqlite`; otherwise the route returns 503). `demo_user_id` has no foreign key, so a lead survives the 24-hour demo cleanup. The repository is `src/lib/db/repositories/leads.ts`.
- **Automations.** Admin-controlled `notification_rules` (trigger `lead_created` or `manual`, audience `demo_leads`, `registered` or `all_leads`, delay 0 to 10080 minutes) write rows to `notification_outbox`, which records due time and status (`queued`, `sent`, `failed`, `cancelled`). Repository: `src/lib/db/repositories/notifications.ts`. No sender exists yet; a later step will read `listDueOutbox` and call `markOutbox`. Migration 009 is pending DBA reviewer approval.
