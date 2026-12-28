# Test plan and triage (Test Lead)

Scope of this pass: the test suite, accounts and access, security, and data integrity (SQLite repositories, migrations, backups). Read-only on product code. Nothing committed, no servers started, `data/` not written.

## Who covers what

| Person | Covers |
|---|---|
| Test Lead | Test suite failures; sign-in, sign-up, approval, pause/disable, demo accounts, sessions; route guards (requireAdmin / requireSection / requireSubmitting); upload path safety and input validation; cookie flags; SQLite repositories, migrations and backups |
| Engineer A | Data layer and API routes (business logic, response shapes, store behaviour) |
| Engineer B | UI and browser flows (components, accessibility, demo and learner screens, Playwright) |

Overlap rule: the API-route bug that an admin cannot review or fetch a learner's submission is already on the board as BUG-008 (Engineer A's area), so it is not logged again. The learner-generates-assignments issue is BUG-002.

## Suite status (`npx vitest run`, run at the start of this pass)

- 490 tests: 485 pass, 5 fail, in 2 files.
- Both failing files are test-fixture problems, not product regressions:
  - `tests/db/migrate.test.ts` (3 tests): expects migrations 001–007 and 7/6 applied. 008 now exists. → BUG-017
  - `tests/db/userTheme.test.ts` (2 tests): the fixture copies every migration except 006, so 007 and 008 run without 006 and 008 fails with `no such column: theme`. → BUG-018
- The failing tests in those two files are the red reproductions for BUG-017 and BUG-018. No duplicate files were added.

## Product bugs found in this pass

| ID | Area | Automated test |
|---|---|---|
| BUG-015 | Sign-in accepts paused / disabled accounts | tests/bugs/BUG-015.test.ts (2 red) |
| BUG-016 | OAuth callback signs in paused / disabled accounts | tests/bugs/BUG-016.test.ts (1 red) |
| BUG-017 | Stale migration counts (test-gap) | existing failing tests in tests/db/migrate.test.ts |
| BUG-018 | userTheme fixture broken by 008 (test-gap) | existing failing tests in tests/db/userTheme.test.ts |
| BUG-019 | Demo sign-up unthrottled, evicts other visitors | manual repro (scrypt cost makes it slow) |

## Checked and clean (no bug logged)

- Route guards: every admin route (`/api/admin/*`, `/api/rules` PUT, `/api/assignments/[id]/key`, `/api/assignments/[id]/submissions/[sid]/review`) uses `requireAdmin`. Learner-only routes use `requireUser`, `requireSection` or `requireSubmitting`. Demo accounts are blocked from submissions and uploads.
- Uploads: file names are server-generated UUIDs, the stored path is rebuilt only from a name that matches the UUID pattern (`uploadPath`), MIME is checked against magic bytes, size is capped at 5 MB, and the download route checks ownership and sends `nosniff` and a sanitised `Content-Disposition`.
- Sessions: only the SHA-256 of the token is stored; the cookie is HttpOnly, SameSite=lax, path `/`, and Secure in production. Sessions are re-checked against account status on every request, so a pause or disable takes effect at once (only the sign-in and OAuth paths are wrong; see BUG-015 and BUG-016).
- Account rules: self-pause, self-reject and self-demote are refused; at least one approved admin must remain; demo accounts stay approved learners; sign-in does not reveal whether an email exists (generic 401 for wrong password or unknown email).
- OAuth: state and PKCE verifier are sealed with HMAC-SHA256 in a short-lived cookie; state compare is constant-time; identities are never linked by email.
- SQL: repositories use bound parameters; the only interpolated strings are fixed column lists.
- Migrations: checksums of applied files are verified; each migration runs in an IMMEDIATE transaction; migration 008 (table rebuild) runs with foreign keys off and checks `foreign_key_check` before commit; backups use `VACUUM INTO` and are checked with `quick_check`, and only 14 are kept.

## Not tested (and why)

- A full browser pass of the account screens (Engineer B).
- Concurrency under real load on SQLite (busy timeouts were read, not measured).
- Rate-limit behaviour across restarts in JSON mode (the limiter is in memory by design).

## How to run

- `npx vitest run` — full suite (the failing files listed above are expected until BUG-017 and BUG-018 are fixed).
- `npx vitest run tests/bugs` — reproduction tests. Each one is red until its fix lands.
