# data/ — Local JSON state

All files are plain JSON, written by the server through `writeJsonAtomic` (temp file, fsync, rename). The server reads them through Route Handlers. The client keeps a mirror in localStorage under `trachtenberg_studio_v1`.

| File | Owner | Status | Schema |
| :--- | :--- | :--- | :--- |
| `user-state.json` | `/api/state` (GET, PUT) | Seeded (Phase 1) | `LearnerState` (below) |
| `curriculum-progress.json` | Curriculum seed, read-only in v1 | Seeded | Stage and tier map |
| `quiz-attempts.json` | `/api/report` (Phase 5) | Empty | `{ schemaVersion, attempts[] }` |
| `session-logs.json` | Session persist (Phase 2) | Empty | `{ schemaVersion, sessions[] }` |
| `assignments.json` | `/api/assignments` (GET, POST), submissions and review routes | Empty | `{ schemaVersion, assignments: [{ assignment, submissions[] }] }` |
| `rules.json` | `/api/rules` (GET any signed-in user, PUT admin only) | Global, created on first admin save; defaults used until then | `{ schemaVersion: 1, stages: StageRules[5] }`. Not per user. See `docs/architecture.md` §10. |
| `demo-access.json` | `/api/demo-access` (GET any signed-in user), `/api/admin/demo-access` (GET and PUT admin only) | Global, created on first admin save; defaults used until then | `{ schemaVersion: 1, sections: { learn, practice, assignments, report, settings: boolean }, items: { learn: moduleId[], practice: skillId[] } }` (`items` optional; missing means all). Not per user. See `docs/architecture.md` §11. |
| `users.json` | `/api/auth/*`, `/api/admin/users*` | Runtime, created on first sign-up (JSON mode only; SQLite mode uses the `users` table) | `{ schemaVersion: 1, users: User[] }`. Passwords are scrypt hashes. Admins are the emails in `ADMIN_EMAILS`, or the first user when that variable is empty. Each user has a `status` (`pending`, `approved`, `rejected`) and a `theme` (`light`, `dark`, `system`; missing = `system`). |
| `path.json` | `/api/path` (GET any signed-in user), `/api/admin/path` (GET and PUT admin only) | Global, created on first admin save; `DEFAULT_PATH` used until then | `{ schemaVersion: 1, stages: { "1"…"5": skillId[] } }`. Not per user. Read by the level gate and Practice order. |
| `messages.json` | `/api/messages` and `/api/messages/[id]/read` (signed-in users), `/api/admin/messages` (GET and POST admin only) | Global, created on first admin message | `{ schemaVersion: 1, messages: Message[] }`. Audience `all`, `group` or `user`. Keeps the latest 200. |
| `sessions.json` | `/api/auth/*` | Runtime | `{ schemaVersion: 1, sessions: { [sha256(token)]: { userId, createdAt, expiresAt } } }`. 14-day sessions. |
| `users/<id>/` | Per-user data | Runtime | `user-state.json`, `quiz-attempts.json`, `session-logs.json`, `assignments.json`. Every data route reads only the signed-in user's folder. |
| `uploads/` | Assignment submissions (`POST .../submissions`) | Folder, git-ignored | Random file names; never shown to clients |
| `mma.sqlite` (+ `-wal`, `-shm`) | SQLite store, used when `MMA_STORE=sqlite` (default is `json`) | Runtime, git-ignored, holds password hashes | Schema in `src/lib/db/migrations/` (001–009). See the SQLite section below. |
| `backups/` | Pre-migration copies (`YYYYMMDD-HHMMSS-before-NNN.sqlite`) and JSON snapshots (`json-<stamp>/`) | Runtime, git-ignored, holds password hashes | 14 newest migration backups kept |

## user-state.json (`LearnerState`, schemaVersion 2)
```json
{
  "userId": "demo",
  "schemaVersion": 2,
  "startedOn": "2026-12-28",
  "activeSkill": "x2",
  "unlocked": ["x2"],
  "skills": {},
  "openErrorTags": {},
  "zeroHintStreak": 0,
  "bestZeroHintStreak": 0,
  "recentLatencyMs": [],
  "updatedAt": "2026-12-28T00:00:00.000Z"
}
```
- `userId`: the account id (`usr_local` was the single-learner value in v1).
- `startedOn`: `YYYY-MM-DD`; drives the week tracker. `activeSkill`: a skill id. `unlocked`: skill ids in unlock order.
- `skills[id]`: per-skill progress (attempts, the last-20 window, Leitner box, mod-9 checks and similar counts).
- `openErrorTags`: counts per `errorTag`. `zeroHintStreak` and `bestZeroHintStreak`: hint-free drill runs. `recentLatencyMs`: the last 50 drill times.
- `PUT /api/state` validates with `validateLearnerState` and returns 422 on a bad shape and 400 on bad JSON. It returns 409 when the server copy is newer. It returns 422 when a skill unlock fails the level gate.

## Atomic write flow
1. Write `.<name>.<pid>.<ms>.tmp` in the same directory.
2. `fsync` the file.
3. `rename` over the target. Rename is atomic on the same filesystem, so a crash leaves the previous file intact.

Tests: `tests/persistence.test.ts (atomic write checks)`.

## assignments.json and uploads/
- `assignments.json`: `{ schemaVersion: 1, assignments: [{ assignment, submissions }], templateHistory? }`. `assignment` holds the seed, level, skills and items (prompt and answer). Optional tracking fields (old files without them stay valid): `assignment.templateId`, `periodKey` (YYYY-MM-DD), `tier`, `startedAt` (set once on first open); `submission.durationSec` (server-computed, null when not started). `templateHistory` (optional, `[{ templateId, assignedAt }]`) is never capped; the six-month window is read from it. Each submission holds the answers, the graded `perItem` results, an optional `upload` record and the teacher review (`status`: `submitted` or `reviewed`). It keeps the newest 50 assignments and 20 submissions each.
- `uploads/`: photos and PDFs of submitted work, stored under random names. The folder is git-ignored. Dropping a submission deletes its file.


## Accounts and per-user folders
- Every `/api/state`, `/api/report` and `/api/assignments` route needs the `mma_session` cookie (401 otherwise).
- Admins are the emails in `ADMIN_EMAILS`. When that variable is empty, the first sign-up becomes `admin`. The first admin receives a copy of the top-level `user-state.json`, `session-logs.json`, `quiz-attempts.json` and `assignments.json`. The originals stay in place. Submissions from before accounts get the admin's `userId`.
- `GET /api/assignments/[id]/key` returns answers to admins only. Learner responses never include `answer` or per-item `expected`.
- `uploads/` is still shared. Each submission records its `userId`, and the file route serves only the owner's files.

## SQLite database (`mma.sqlite`)
Chosen by `MMA_STORE`: `json` (default, the files above) or `sqlite`. The JSON files stay in place after a cut-over as a read-only archive (decision D2). Single writer process only (D7).

Tables (migrations): `001_init`: `groups`, `users`, `sessions`, `rate_limits`, `skills` and `error_tags` (seeded), `learner_state`, `skill_progress`, `skill_history`, `latency_samples`, `learner_error_counts`, `attempts`, `attempt_error_tags`, `session_logs`, `import_runs`. `002_rules_path`: `rules` (seeded, 5 stages), `learning_path` (seeded, `skill_id` UNIQUE, decision D3). `003_assignments`: `assignments`, `assignment_skills`, `assignment_items`, `submissions`, `submission_answers`, `teacher_reviews`, `teacher_review_items`, `file_tombstones`. `004_messages`: `messages`, `message_reads`. `005_social_sign_in`: `users.social_only` column and `user_identities` (PRIMARY KEY (provider, provider_user_id), ON DELETE CASCADE, index `user_identities_user`). `006_user_theme`: `users.theme` (CHECK light/dark/system, default `system`); drops index `users_one_demo` (one demo account only) and adds `users_demo_created`. `007_assignment_tracking`: new nullable columns `assignments.template_id`, `period_key`, `tier` (easy/medium/hard), `started_at`, and `submissions.duration_sec` (0 to 86400); new table `assignment_template_history (user_id, template_id, assigned_at)`, never capped, removed only with the user. Old rows keep NULL in the new columns; old JSON files stay valid because every new field is optional. `008_account_status`: `users.status` adds `paused` and `disabled` (table rebuild, foreign keys off during the rebuild). `009_leads_and_automations`: new tables `leads` (demo-visitor leads, no FK to users, so a lead survives the demo cleanup; email lowercase; willingness and consent checked), `notification_rules` (admin-controlled automation rules), `notification_outbox` (queued messages; `rule_id` set to NULL when its rule is deleted). Nothing sends from the outbox yet.

- Email is stored lower case (CHECK) and unique (NOCASE). At most one demo account (partial unique index).
- Caps are triggers: attempts 200 per user, session logs 500, skill history 50 per skill, latency 50, messages 200 globally, submissions 20 per assignment, assignments 50 per user. Rate-limit rows are pruned to 15 minutes on insert.
- Deleting an assignment cascades to its submissions and writes `file_tombstones`; the app unlinks those files (`sweepUploads`).
- Passwords (`users.password_hash`) and token hashes (`sessions.token_hash`, sha256 only) are the sensitive columns.

### Backups and restore
- Before each pending migration on a non-empty database: `data/backups/<YYYYMMDD-HHMMSS>-before-<NNN>.sqlite`, checked with `quick_check`. The 14 newest are kept.
- Restore (rollback, decision D5, no export tool yet): stop the server, copy the chosen backup over `data/mma.sqlite`, delete `data/mma.sqlite-wal` and `data/mma.sqlite-shm`, set `MMA_STORE=json` if the JSON files are to be used again, start, and run `PRAGMA integrity_check`.
- The cut-over importer never deletes or moves the JSON files (`importJson.ts`). Its `snapshotJson` copies them to `data/backups/json-<stamp>/`.
- First sign-up in sqlite mode: the first account becomes admin and receives a copy of `user-state.json`, `quiz-attempts.json`, `session-logs.json` and `assignments.json` from this folder (copy only; `import_runs` keeps a rerun from copying the same content twice). Later accounts copy nothing. The JSON files stay here as an archive.
- If the first sign-up's copy failed (its rows are rolled back and the error is logged), rerun it after fixing the file: `MMA_CUTOVER_STEP=import npx vitest run --config scripts/vitest.cutover.config.mts`. It needs an admin account and `data/mma.sqlite`, reads the JSON only, and `import_runs` makes it copy each file once.
- The importer has no general CLI or npm script. Apart from the `import` step above, it is called from code only, after the cut-over is approved.

## Social sign-in environment (no secrets in this repo)
Set these in the server environment. Nothing is stored in `data/`.
- `OAUTH_GOOGLE_CLIENT_ID`, `OAUTH_GOOGLE_CLIENT_SECRET`: Google sign-in is enabled only when both are set.
- `OAUTH_GITHUB_CLIENT_ID`, `OAUTH_GITHUB_CLIENT_SECRET`: GitHub sign-in is enabled only when both are set.
- `OAUTH_STATE_SECRET`: HMAC key for the sign-in state cookie. Required, or sign-in is refused with 503.
- `APP_BASE_URL`: public origin, default `http://localhost:3000`. Redirect URIs are `APP_BASE_URL` + `/api/auth/oauth/google/callback` and `/api/auth/oauth/github/callback`.
