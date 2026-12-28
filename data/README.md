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
| `users.json` | `/api/auth/*` | Runtime, created on first sign-up | `{ schemaVersion: 1, users: User[] }`. Passwords are scrypt hashes. The first user is `admin`. |
| `sessions.json` | `/api/auth/*` | Runtime | `{ schemaVersion: 1, sessions: { [sha256(token)]: { userId, createdAt, expiresAt } } }`. 14-day sessions. |
| `users/<id>/` | Per-user data | Runtime | `user-state.json`, `quiz-attempts.json`, `session-logs.json`, `assignments.json`. Every data route reads only the signed-in user's folder. |
| `uploads/` | Assignment submissions (`POST .../submissions`) | Folder, git-ignored | Random file names; never shown to clients |
| `mma.sqlite` (+ `-wal`, `-shm`) | SQLite store, used when `MMA_STORE=sqlite` (default is `json`) | Runtime, git-ignored, holds password hashes | Schema in `src/lib/db/migrations/` (001–004). See the SQLite section below. |
| `backups/` | Pre-migration copies (`YYYYMMDD-HHMMSS-before-NNN.sqlite`) and JSON snapshots (`json-<stamp>/`) | Runtime, git-ignored, holds password hashes | 14 newest migration backups kept |

## user-state.json (`LearnerState`, schemaVersion 1)
```json
{
  "userId": "usr_local",
  "schemaVersion": 1,
  "activeStage": 1,
  "activeRule": "x2",
  "unlockedRules": ["x2"],
  "rules": {},
  "openErrorTags": {},
  "updatedAt": "2026-12-28T00:00:00.000Z"
}
```
- `activeStage`: 1–5. `activeRule`: a Stage 1 rule id. `unlockedRules`: rule ids.
- `rules[id]`: `{ attempts, correct, last20: boolean[] }`. Added in Phase 2.
- `openErrorTags`: counts per `errorTag`.
- `PUT /api/state` validates with `validateLearnerState` and returns 422 on a bad shape and 400 on bad JSON.

## Atomic write flow
1. Write `.<name>.<pid>.<ms>.tmp` in the same directory.
2. `fsync` the file.
3. `rename` over the target. Rename is atomic on the same filesystem, so a crash leaves the previous file intact.

Tests: `tests/persistence.test.ts (atomic write checks)`.

## assignments.json and uploads/
- `assignments.json`: `{ schemaVersion: 1, assignments: [{ assignment, submissions }] }`. `assignment` holds the seed, level, skills and items (prompt and answer). Each submission holds the answers, the graded `perItem` results, an optional `upload` record and the teacher review (`status`: `submitted` or `reviewed`). It keeps the newest 50 assignments and 20 submissions each.
- `uploads/`: photos and PDFs of submitted work, stored under random names. The folder is git-ignored. Dropping a submission deletes its file.


## Accounts and per-user folders
- Every `/api/state`, `/api/report` and `/api/assignments` route needs the `mma_session` cookie (401 otherwise).
- The first sign-up becomes `admin` and receives a copy of the top-level `user-state.json`, `session-logs.json`, `quiz-attempts.json` and `assignments.json`. The originals stay in place. Submissions from before accounts get the admin's `userId`.
- `GET /api/assignments/[id]/key` returns answers to admins only. Learner responses never include `answer` or per-item `expected`.
- `uploads/` is still shared. Each submission records its `userId`, and the file route serves only the owner's files.

## SQLite database (`mma.sqlite`)
Chosen by `MMA_STORE`: `json` (default, the files above) or `sqlite`. The JSON files stay in place after a cut-over as a read-only archive (decision D2). Single writer process only (D7).

Tables (migrations): `001_init`: `groups`, `users`, `sessions`, `rate_limits`, `skills` and `error_tags` (seeded), `learner_state`, `skill_progress`, `skill_history`, `latency_samples`, `learner_error_counts`, `attempts`, `attempt_error_tags`, `session_logs`, `import_runs`. `002_rules_path`: `rules` (seeded, 5 stages), `learning_path` (seeded, `skill_id` UNIQUE, decision D3). `003_assignments`: `assignments`, `assignment_skills`, `assignment_items`, `submissions`, `submission_answers`, `teacher_reviews`, `teacher_review_items`, `file_tombstones`. `004_messages`: `messages`, `message_reads`.

- Email is stored lower case (CHECK) and unique (NOCASE). At most one demo account (partial unique index).
- Caps are triggers: attempts 200 per user, session logs 500, skill history 50 per skill, latency 50, messages 200 globally, submissions 20 per assignment, assignments 50 per user. Rate-limit rows are pruned to 15 minutes on insert.
- Deleting an assignment cascades to its submissions and writes `file_tombstones`; the app unlinks those files (`sweepUploads`).
- Passwords (`users.password_hash`) and token hashes (`sessions.token_hash`, sha256 only) are the sensitive columns.

### Backups and restore
- Before each pending migration on a non-empty database: `data/backups/<YYYYMMDD-HHMMSS>-before-<NNN>.sqlite`, checked with `quick_check`. The 14 newest are kept.
- Restore (rollback, decision D5, no export tool yet): stop the server, copy the chosen backup over `data/mma.sqlite`, delete `data/mma.sqlite-wal` and `data/mma.sqlite-shm`, set `MMA_STORE=json` if the JSON files are to be used again, start, and run `PRAGMA integrity_check`.
- The cut-over importer never deletes or moves the JSON files (`importJson.ts`). Its `snapshotJson` copies them to `data/backups/json-<stamp>/`.
- The importer has no entry point yet (no CLI or npm script). It is called from code only, after the cut-over is approved.

