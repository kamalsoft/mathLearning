# Mental Math Atelier

A dark-mode learning app for Trachtenberg mental math. Learners work through five stages, from right-to-left neighbour rules to expert shortcuts. Admins control the level rules, the learning path and access.

## 1. Technical architecture and installation

### Stack

| Part | What the project uses |
| :--- | :--- |
| Framework | Next.js 16 (App Router), installed 16.5.3 |
| UI | React 19, Tailwind CSS v4 (PostCSS plugin), dark mode |
| Language | TypeScript, `strict` on in `tsconfig.json` |
| Diagrams | Mermaid 13, rendered in the browser with a source fallback |
| PDFs | pdf-lib 1.17 (printable worksheets and assignment PDFs) |
| Tests | Vitest 5 (`npm test`) |
| Storage | JSON files under `data/` (default) or SQLite through better-sqlite3 (see Storage) |
| Browser copy | localStorage key `trachtenberg_studio_v1` |

### Plugin kernel

- `src/core/hookKernel.ts` is a typed hook kernel in the style of Intuit Hooks. It has four kinds: basic, waterfall, bail and loop.
- `src/core/studio.ts` builds the client kernel with `createStudioKernel()`. It registers seven plugins from `src/plugins/`: Stage1RulesPlugin, Stage2VerificationPlugin, Stage3UtPlugin, Stage4DivisionSquaresPlugin, Stage5HybridPlugin, RemediationDiagramPlugin and StateReducerPlugin.
- `submitAnswer()` in `studio.ts` runs one pipeline: `onAnswerValidate` (grade), then `onRemediationSelect` if an error tag was set, then `onStateReduce` (update the learner's state).
- On the server, `src/lib/userDataStore.ts` adds JsonStoragePlugin to `onSessionPersist` for the JSON store.

| Hook | Kind | Used for |
| :--- | :--- | :--- |
| `onDrillGenerate` | Waterfall | Checks the generated drill spec |
| `onAnswerValidate` | Bail | Grades an answer and tags the error |
| `onRemediationSelect` | Bail | Picks the remediation card for an error tag |
| `onStateReduce` | Waterfall | Updates boxes, the 20-drill window, unlocks and error counts |
| `onSessionPersist` | Basic | Writes the learner's state file (server only) |
| `onLearnerLoop` | Loop | Kernel support only; no plugin taps it |

### Directory layout

```text
src/app/             pages (page.tsx) and API routes (api/**)
src/core/            hook kernel, studio kernel, shared types
src/plugins/         kernel plugins: stages 1-5, remediation, state reducer, JSON storage
src/lib/             engines and stores: rules.ts, path.ts, demoAccess.ts, auth/, db/, *Store.ts
src/components/      UI: admin, auth, assignments, learn, messages, practice, progress, report, settings
src/content/learn.ts Learn modules and sections
data/                runtime data (git-ignored except README.md); see data/README.md
docs/                architecture, stages matrix, database design, memory notes
scripts/             one-off SQLite cut-over runner (not in npm scripts)
tests/               Vitest suites (tests/db/ for the SQLite layer)
```

### API routes

Guards: **none** = public. **user** = any signed-in account (401 otherwise). **section X** = a user, but a demo account passes only while the admin has switched section X on (403 otherwise). **admin** = admin role (401 when signed out, 403 for other users).

| Route | Method | Guard |
| :--- | :--- | :--- |
| `/api/auth/signup` | POST | none. A new account is `pending` unless it is the first or a configured admin |
| `/api/auth/signin` | POST | none. Rate-limited (429). Pending or rejected accounts get 403 |
| `/api/auth/signout` | POST | none |
| `/api/auth/demo` | POST | none. Starts a new demo account for the visitor |
| `/api/auth/me` | GET | user |
| `/api/auth/me` | PATCH | section `settings` |
| `/api/auth/oauth/status` | GET | none. Reports which providers are set up, no secrets |
| `/api/auth/oauth/[provider]/start` | GET | none. 404 for unknown providers, 503 when not set up |
| `/api/auth/oauth/[provider]/callback` | GET | none. Checks the signed state cookie |
| `/api/state` | GET | section `practice`. 404 when no state file exists |
| `/api/state` | PUT | section `practice`. 422 when a skill unlock fails the level gate |
| `/api/report` | GET | section `report` |
| `/api/report` | POST | section `report` for `kind: "quiz"`; section `practice` for `kind: "drill"` |
| `/api/rules` | GET | user |
| `/api/rules` | PUT | admin |
| `/api/path` | GET | user |
| `/api/demo-access` | GET | user |
| `/api/messages` | GET | user |
| `/api/messages/[id]/read` | POST | user |
| `/api/assignments` | GET | section `assignments`. Item answers are removed from the response |
| `/api/assignments` | POST | section `assignments` (`action: "generate"`) |
| `/api/assignments/[id]/submissions` | POST | section `assignments` (multipart; optional upload) |
| `/api/assignments/[id]/submissions/[sid]/file` | GET | section `assignments`. Owner only |
| `/api/assignments/[id]/submissions/[sid]/review` | PATCH | admin |
| `/api/assignments/[id]/key` | GET | admin |
| `/api/admin/users` | GET | admin |
| `/api/admin/users/[id]` | PATCH | admin (status, group, role) |
| `/api/admin/users/[id]/report` | GET | admin |
| `/api/admin/messages` | GET | admin |
| `/api/admin/messages` | POST | admin |
| `/api/admin/path` | GET | admin |
| `/api/admin/path` | PUT | admin |
| `/api/admin/demo-access` | GET | admin |
| `/api/admin/demo-access` | PUT | admin |

Session: a random token in the `mma_session` cookie, stored as a hash, valid 14 days.

### Storage

- **JSON files (default).** Files under `data/` are written through a temp file, `fsync`, then rename. `data/README.md` lists every file and its owner.
- **SQLite (the current decision).** Set `MMA_STORE=sqlite` in `.env.local` to use `data/mma.sqlite`. The app reads `.env.local` at start-up only, so restart after a change. The connection uses WAL mode and foreign keys. Only one server process may write (decision D7).
- **Cut-over is not complete.** Until it is, the JSON files stay the default and remain a read-only archive. They are not deleted or moved by the import.

### Environment and prerequisites

- **Node:** there is no `.nvmrc` and no `engines` field in `package.json`, so the tested version is **Node 22**.
- The project uses `better-sqlite3`, a native module. Use an install that has a matching prebuilt binary or build tools.
- Environment variables (names only; values are never stored in this repo):

| Name | Required | Purpose |
| :--- | :--- | :--- |
| `MMA_STORE` | no | `sqlite` selects the SQLite store. Anything else (or unset) uses JSON files |
| `ADMIN_EMAILS` | no | Comma-separated emails. An account signing up with one of these is an approved admin. When empty, the first account becomes admin |
| `OAUTH_GOOGLE_CLIENT_ID` | for Google | Google sign-in is on only when both Google variables are set |
| `OAUTH_GOOGLE_CLIENT_SECRET` | for Google | See above |
| `OAUTH_GITHUB_CLIENT_ID` | for GitHub | GitHub sign-in is on only when both GitHub variables are set |
| `OAUTH_GITHUB_CLIENT_SECRET` | for GitHub | See above |
| `OAUTH_STATE_SECRET` | for social sign-in | Signs the sign-in state cookie. Without it, sign-in returns 503 |
| `APP_BASE_URL` | no | Public origin for redirects. Default `http://localhost:3000` |
| `MMA_DATA_DIR` | tests only | Folder used instead of `data/`. `vitest.config.mts` sets it to a temp folder |
| `MMA_DB_FILE` | tests only | SQLite file used instead of `data/mma.sqlite`. Set by the test config |

### Install and run

| Command | What it does |
| :--- | :--- |
| `npm install` | Installs dependencies from `package-lock.json` |
| `npm run dev` | Starts the Next.js development server (default `http://localhost:3000`) |
| `npm run build` | Builds the production app with `next build` |
| `npm start` | Serves the built app with `next start` |
| `npm test` | Runs `vitest run` on `tests/**/*.test.ts`, using temp folders for data |
| `npx tsc --noEmit` | Type-checks the project without writing files |
| `npm run test:watch` | Runs Vitest in watch mode |

### Creating and backing up the database

- **Creation.** The first time the SQLite store opens (`getDb()` in `src/lib/db/connection.ts`), it creates `data/mma.sqlite` if needed and applies the migrations in `src/lib/db/migrations/` in order: `001_init` to `005_social_sign_in`. Each runs in its own transaction.
- **Backup before migrating.** If the database already has a migration applied and another one is pending, the app first writes `data/backups/<YYYYMMDD-HHMMSS>-before-<NNN>.sqlite` with `VACUUM INTO` and checks the copy with `quick_check`. The 14 newest backups are kept. A brand-new database has nothing to back up.
- **Restore.** Stop the server. Copy the chosen backup over `data/mma.sqlite`. Delete `data/mma.sqlite-wal` and `data/mma.sqlite-shm`. Set `MMA_STORE=json` if the JSON files should be used again. Start the server and run `PRAGMA integrity_check`.
- **Cut-over from JSON (manual, one step at a time).** Run from the project root:

```text
MMA_CUTOVER_STEP=snapshot npx vitest run --config scripts/vitest.cutover.config.mts
MMA_CUTOVER_STEP=migrate  npx vitest run --config scripts/vitest.cutover.config.mts
MMA_CUTOVER_STEP=report   npx vitest run --config scripts/vitest.cutover.config.mts
MMA_CUTOVER_STEP=import   npx vitest run --config scripts/vitest.cutover.config.mts
```

  - `snapshot` copies every top-level JSON file to `data/backups/json-<stamp>/` and checks each copy by SHA-256.
  - `migrate` creates `data/mma.sqlite` through the migration runner. It refuses if the file already exists.
  - `report` lists the tables and the applied migrations.
  - `import` reads the JSON into the first admin's rows. It needs an admin account. It never writes to or moves the JSON files.
- **Import is once per file.** The first sign-up in SQLite mode copies the four top-level files (`user-state.json`, `quiz-attempts.json`, `session-logs.json`, `assignments.json`) into the first admin's rows. If that copy fails, the account is still created and the error is logged. Rerun the `import` step by hand after fixing the file. The `import_runs` table makes each file copy once.

## 2. Functional

This section describes what a learner sees and does. The pages are in `src/components/`; the content is in `src/content/learn.ts`.

The top tabs are **Learn**, **Practice**, **Assignments**, **Report** and **Settings**. Admins also see an **Admin** tab. A demo account sees the same tabs, and a tab that the admin has switched off is greyed out (see Users).

### Learn

- Nine modules, each with sections: Foundations, Stage 1 Tier 1 (×2, ×11, ×12), Tier 2 (×5, ×6, ×7), Tier 3 (×9, ×8, ×4, ×3), Stage 2 (Eleven Rule and mod-9), Stage 3 (UT), Stage 4 (division and squares), Stage 5 (×25, ×125, complements) and Errors.
- Sections use steppers (step through a worked example), try-it drills, Mermaid diagrams and checkpoints that test one skill.
- The Learn tab opens at the module for the learner's current stage.
- Reading Learn does not unlock anything. Unlocks come from Practice.

### Practice

- **Drills** are grouped by skill. Skills unlock in the learning path order, one after another, when the level gate passes (see Level gates).
- **Stage 1 column-entry mode** asks for each output digit from right to left. A wrong digit shows the column formula and can be retried.
- **mod-9 check.** Stage 2 and up, and every skill from week 3 on, require a mod-9 check (the digit-sum check) before the answer is accepted. The panel is labelled "Mod-9 check (required at this stage)".
- **Mistake diagnosis.** After a wrong Stage 1 answer, the learner picks the first column that went wrong. This is a learning aid and changes no progress.
- **Remediation.** Each error tag has a remediation card and a diagram. The Errors module explains them.
- **Daily plan.** Shows today's items, the skills due for review, and the week-3 mod-9 reminder.
- **Timed sprint.** 60 seconds, no hints. It is saved as a quiz attempt and does not change progress.
- **Stuck card.** A skill with 40 or more drills under 90% gets a "Stuck" card. It unlocks nothing.
- **Review.** Leitner boxes schedule review of earlier skills. A skill with decayed accuracy is re-queued, and the banner says "Re-queued for review".

### Assignments

- **Generate.** Creates an assignment at the learner's current level. The level is the highest unlocked stage. The skills come from the unlocked skills at that stage, plus unlocked skills linked to open error tags.
- **Print or PDF.** "Print" opens the browser print view. "Download PDF" builds a PDF. The learner sheet shows prompts only.
- **Complete on paper, then enter answers.** Type each answer on the form. The answers are graded on submit.
- **Optional upload.** A photo or PDF of the work: JPEG, PNG or PDF, up to 5 MB. The file type is checked from the file's first bytes.
- **Teacher notes.** The admin writes an overall note and a note per item. The learner sees the status "Submitted" or "Reviewed".
- The "Include teacher answer key in the PDF" option is off by default. The list endpoint no longer sends item answers, so this option may print no answers. This is not verified in a browser.

### Report

- **Composite Mastery Index.** A weighted score: accuracy 40%, speed 25%, mod-9 discipline 20%, zero-hint streak 15%.
- **Skill mastery table.** Each skill with its stage, attempts and results.
- **Error heatmap.** Click an error tag to open its remediation diagram and start a short targeted quiz.
- **Adaptive capstone.** A mixed quiz weighted toward the learner's most frequent error tags. Export as JSON or Markdown.
- **Progress chart.** Weekly accuracy and median time, from saved attempts.
- **Worksheets.** A generated printable worksheet, with Print and Download PDF.
- **Snapshots.** Attempt history can export a report snapshot as JSON or Markdown.
- **Badges.** Up to eight badges: Stage 1 to Stage 5 complete, Mod-9 habit, Speed, and Zero-hint streak 10.
- **Banners.** "Stage N unlocked", "Keep going", "Gate: what is missing" and decay alerts. Dismissing a banner lasts for the page visit only.
- **Assignment tracking.** The latest status of each assignment.

### Settings

- Account details: email and role (read-only), and name and profile fields (study level, goal, daily minutes, timezone, reminders). Saving sends `PATCH /api/auth/me`.
- **Messages inbox.** Messages from the admin appear here (see Messages).
- **Sign out.**

### Level gates

A skill's successor unlocks only when the level gate passes. The admin sets the rules per stage in the **Rules** tab. The defaults are below.

| Field | Range | Default | Meaning |
| :--- | :--- | :--- | :--- |
| `masteryThreshold` | 0.5 to 1 | 0.9 | Rolling accuracy the skill needs. The base 90% rule still applies |
| `masteryWindow` | 5 to 50 | 20 | Most recent drills the accuracy is measured over |
| `minAttemptsPerSkill` | 1 to 200 | 20 | Lifetime drills before the skill can pass |
| `modNineMinPercent` | 0 to 100 | 0 | Required mod-9 check rate. Stage 2 and up, mod-9 skills only |
| `maxOpenErrorTagsPerStage` | 0 to 50 | 50 | Open errors allowed for the stage. 50 means no limit |

```mermaid
flowchart LR
    A["Learner answers a drill"] --> B{"Skill mastery met?<br/>attempts, window, accuracy"}
    B -- "No" --> C["Skill stays active<br/>reasons listed in the banner"]
    B -- "Yes" --> D{"Stage rules met?<br/>mod-9 rate, open errors"}
    D -- "No" --> C
    D -- "Yes" --> E["Next skill in the learning path unlocks"]
```

Examples of the reasons shown: "3 drills short of 20 attempts for x3", "x3: 17 of 20 recent drills correct (needs 90%)", "mod-9 check rate 60% (needs 80%)", "2 open errors in Stage 2 (max 0)". The server also refuses a save that unlocks a skill whose gate fails (HTTP 422).

### Learning path

The default path puts each skill in a stage, in order. Stage 1 is x2, x11, x12, x5, x6, x7, x9, x8, x4 and x3. Stage 2 is the Eleven Rule and mod 9. Stage 3 is the UT ramp (2×2, 3×2, 4×3). Stage 4 is division and squares. Stage 5 is ×25, ×125 and complements. The admin can change the order and move skills between stages (see Users). Learners read it through `GET /api/path`.

### Messages

Admin messages have a title, a body of up to 2,000 characters, and an audience: everyone, one group, or one learner. Learners see them in the Settings inbox and can mark them as read. The server keeps the latest 200 messages.

## 3. Users

### Roles

| Role | Who | What they can do |
| :--- | :--- | :--- |
| Visitor | Anyone, not signed in | See the landing page and the levels view ("See the levels"), start the demo ("Try the demo"), sign up, sign in with email and password, or with Google or GitHub when they are set up |
| Demo visitor | Anyone who pressed "Try the demo" | Use the sections the admin has switched on (learn and practice by default). Other sections show "Available after you sign up to the app". Cannot sign in with a password |
| Learner | An approved account | Learn, practise, submit assignments, use Report and Settings, read messages. Sees only their own data |
| Admin | An approved admin account | Everything a learner can do, plus the Admin tab (see below) |

### Admin account

- **Set by configuration.** An account whose email is listed in `ADMIN_EMAILS` (comma-separated) is an approved admin when it signs up.
- **First account.** When `ADMIN_EMAILS` is empty, the first account created becomes an approved admin, and it takes over the pre-accounts data.
- If `ADMIN_EMAILS` is set, an account that is not listed is a learner, even if it is the first account.
- An admin cannot reject their own account or demote themselves. At least one approved admin must remain.

### Sign-up and approval

Only the admin's approval makes a new learner account usable. A new learner must wait for the access request to be accepted.

```mermaid
flowchart LR
    S["Learner signs up"] --> P["Account is pending"]
    P --> W["Sign-up screen says the access request is waiting for review"]
    W --> T{"Admin reviews it in Approvals"}
    T -- "Approve" --> OK["Account is approved; learner can sign in"]
    T -- "Reject" --> NO["Account is rejected; sign-in is refused"]
    P -. "Sign-in attempt" .-> X["Refused: waiting for admin approval"]
```

- After sign-up, the form shows: "Your access request is waiting for review by the administrator. You can sign in once it is accepted."
- A pending learner who tries to sign in gets: "Your account is waiting for admin approval."
- A rejected learner gets: "This account was not approved. Contact the administrator."
- Social sign-in follows the same rules: a new social account is pending unless it is the first or a configured admin.

### Social sign-in

- Google and GitHub are **off until the project owner registers the OAuth apps** under the project's own account, and sets the `OAUTH_*` and `OAUTH_STATE_SECRET` variables. A provider is on only when both its ID and secret are set. The buttons show "Not set up yet" until then.
- Apple, Microsoft and Discord are placeholders only ("Coming soon"). They have no sign-in behind them.
- Accounts are matched by provider identity, never by email. If an email already belongs to another account, sign-in is refused with "That email already has an account".

### Admin console

The Admin tab has six views.

| View | What the admin does |
| :--- | :--- |
| Approvals | Approve or reject sign-ups waiting for review. Rejecting asks for confirmation first |
| Learners | See each learner's status, group, last sign-in, skills mastered, drill count and quiz attempts. Set the group. Open a learner's report (progress, decay alerts, composite index, quiz attempts, assignment submissions). The API also accepts a role change (`PATCH /api/admin/users/[id]`), but no screen sets it |
| Rules | Set the level gate fields for each stage (see Level gates) |
| Learning path | Reorder skills in each stage, move a skill to another stage, save the path, or load the default |
| Messages | Send a message to everyone, to one group, or to one learner, and see the sent list |
| Demo access | Switch demo sections on or off |

Teacher review and answer key (admin only): read the learner's answers, view the answer key (`GET /api/assignments/[id]/key`), and write the review notes. Uploaded photos and PDFs are served only to the account that uploaded them, so the admin cannot open them through the app.

### Demo account

- Each press of "Try the demo" creates a new demo learner account and seeds it with fresh demo data. The data is reset on every entry.
- Demo accounts cannot sign in with a password. Sign-in returns "Use Try the demo".
- A demo account is removed after 24 hours. When more than 200 demo accounts exist, the oldest are removed first.
- The admin decides which demo sections are open. The defaults are learn and practice on; assignments, report and settings are off.
- Sections the admin has not opened are greyed out for demo visitors, and the server refuses their API calls with 403.
