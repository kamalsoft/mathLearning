# Backlog

Status values: **Done** (on main), **Done, not merged** (on branch `feature/demo-item-controls`, not in a pull request), **Needs review** (waiting for the DBA reviewer or an admin check), **In progress**, **Partial**, **Planned** (agreed), **Idea** (suggested, not agreed), **Decision** (needs your answer).

Last updated after the account controls and bug round.

## Working tree (read first)

- Branch `feature/demo-item-controls` holds all uncommitted work from the assignment, account, bug-fix and leads areas. Nothing from it is on main except PR #1 and PR #2.
- Migration 007 (assignment tracking) is applied to the live database; a DBA re-check of the removed-index change is still open. The index was restored to match the applied file.
- Migration 008 (account status, disabled and paused) is **DBA approved**. It applies when the app restarts.
- Migration 009 (leads and automations) is in progress. Needs DBA approval before merge.
- Typecheck and tests are green (61+ files, 508 tests) at the last run.

## Bugs (docs/bugs/BOARD.md)

| ID | Item | Status |
|----|------|--------|
| BUG-001 to BUG-018 | Found and fixed in the bug round | Signed off by QA, except BUG-002 and BUG-019 |
| BUG-002 | Learners can generate their own assignments via the API | **Decision**: is learner generation intended? |
| BUG-019 | Demo sign-in has no rate limit; the cap evicts live visitors | **Decision**: per-visitor rate limit, or refuse when full? |
| BUG-011 | Admin rotation settings (weekly Thursday or 2nd Thursday) not built | Planned (see S3) |
| BUG-012 | Six-month window strict vs inclusive | Decision (product convention) |

## Accounts and access

| # | Item | Status | Notes |
|---|------|--------|-------|
| A1 | Admin pause, disable, re-enable, activate | Done, not merged | Disable works in SQLite after restart (migration 008). |
| A2 | Admin force sign-out everywhere | Done, not merged | Works in SQLite (fixed this round) and JSON. |
| A3 | Admin Learners screen: disable, enable, sign out buttons | Done, not merged | Needs a browser check as admin. |
| A4 | Demo visitors: reset progress button | Idea | Demo data already resets on each visit. |

## Leads and automations (new)

| # | Item | Status | Notes |
|---|------|--------|-------|
| L1 | Collect name, email, optional phone, willingness to join, marketing consent at demo start | In progress | Lead rows kept after the 24-hour demo cleanup. Migration 009 in progress. |
| L2 | Two selections on the Learners screen: registered learners and demo visitors (leads) | Planned | Depends on L1. |
| L3 | Automation rules, controlled by admin: trigger, audience, delay, message, enable/disable | In progress | Tables in migration 009. Admin screen planned. |
| L4 | Outbox and delivery: in-app messages for registered learners | Planned | Leads have no account, so in-app does not reach them. |
| L5 | Email and SMS provider and sender address for lead notifications | Decision, owner: you | Choose a provider (e.g. Resend or SendGrid for email, Twilio for SMS) and a sender address. Nothing is sent until chosen. |
| L6 | Consent wording and privacy notice on the demo form | Decision, owner: you | Suggested wording below. Unticked by default. |
| L7 | Learners screen redesign (tabs, search, filters, table, mobile cards, empty states) | Planned | Requested. Depends on L2. |

## Time tracking (new)

| # | Item | Status | Notes |
|---|------|--------|-------|
| T1 | Track daily time spent on assignments and on practice, per learner | Planned | Assignments already record duration (S5). Practice needs session start and end times. Store per day per learner. |
| T2 | Show today's hours, against the daily target, in the header banner | Planned | Depends on T1. Shows assignment time and practice time separately. Uses the learner's daily minutes setting as the target. |
| T3 | Admin view of time per learner (daily and weekly totals) | Idea | Depends on T1. Could join the Learners report. |

## Assignments

| # | Item | Status | Notes |
|---|------|--------|-------|
| S1 | Template bank: 1,020 unique assignments | Done, not merged | Easy and hard Stage 1 templates currently the same size. |
| S2 | Selection by age band and study level | Done, not merged | |
| S3 | Rotation: weekly Thursday or 2nd Thursday monthly (admin setting) | Partial | Logic tested. Admin setting storage, route and screen not built. |
| S4 | Six-month uniqueness per learner | Done, not merged | Migration 007 applied. Generation writes history. |
| S5 | Completion time per assignment | Done, not merged | Start route added. |
| S6 | Admin assignment management screen (templates, rotation, trends) | Planned | Admin-only, enforced on server. |
| S7 | Trends: completion rate, accuracy and time per template and skill | Planned | |
| S8 | Suggest new templates from trends | Idea | |
| S9 | Generation from the template bank | Done, not merged | Via the bug round (BUG-009). |
| S10 | Stage 1 easy templates use smaller numbers | **Decision** | Needed for real tier difference. |

## Platform

| # | Item | Status | Notes |
|---|------|--------|-------|
| P1 | Modern admin console (sidebar, stat cards, toasts) | Done, not merged | Needs a browser check as admin, both themes. |
| P2 | Demo access items and restricted demo views | Done | PR #2 merged. |
| P3 | Server-side practice limit for demo visitors | Done | PR #2 merged. |
| P4 | Restyle the rest of the app (learner screens, landing, report) | Idea | After the admin console is checked. |
| P5 | Browser test suite for admin and demo flows, in the repo | Idea | Scripts are in the scratchpad only. |
| P6 | Browser check of restricted demo views and the Demo access page | Planned | Needs an admin to turn sections on. |
| P7 | Browser check of approval flow and sign-up | Planned | Needs an agreed test account. |


### L6 suggested wording (for your review)

- **Label of the consent box:** "Email me offers, updates and new-joiner promotions from Mental Math Atelier. I can unsubscribe any time."
- **Privacy line under the form:** "We store your name, email, optional phone and start date to contact you about the app. Your demo progress is deleted after 24 hours. We never sell your details."
- **Phone field hint:** "Optional. Used only for SMS if you opt in." (Add a second, separate tick box for SMS if SMS is used.)
- **Start-timing question:** "When would you like to start learning?"

## Decisions needed (summary)

1. BUG-002: should learners generate their own assignments?
2. BUG-019: per-visitor rate limit, or refuse new visits when the cap is full?
3. L5: which email and SMS provider, and which sender address?
4. L6: consent wording and privacy notice for the demo form.
5. S10: change the Stage 1 generator for easy templates?
6. Git: purge the five learner data files from history (force-push)? Not done.
7. Commit: commit the whole working tree to a branch and open a pull request, or hold until migration 009 is approved?

## Suggested next (not agreed)

- Audit log for admin actions (who disabled, approved, signed out, and when).
- Rate limit on demo visits per IP.
- Learner data export (own report and assignment history).
- Automated backups of `data/mma.sqlite` on a schedule.
