# Session Context — Mental Math Atelier

> Single source of truth for Claude Code (`memory-management` skill).
> Synced with `data/user-state.json` (only the fields that file holds). Max ~40 lines.

## Snapshot
- **Project:** Mental Math Atelier (Next.js 16 App Router, React 19, Tailwind v4, dark mode). Storage: JSON files under `data/` (default) or SQLite (`MMA_STORE=sqlite`, the current decision). JSON stays as the archive until the cut-over is complete.
- **Last Updated:** 2026-12-31
- **UI skills applied (branch `feature/ui-skills-landing`, uncommitted):** CSS-only motion and glass on the landing views and admin (stat cards, sidebar, segmented control, heading); `SubmitButton` (spinner, fixed width) on 11 forms. No Three.js, no Framer Motion (owner default). Theme: Light is the default for every page; Dark and System remain choices in Settings. All-pages pass on branch `feature/ui-skills-all-pages` (plan approved 2026-12-31): Bento/Collapsible added; Report, Settings, Assignments, app header, Learn outline and Help done. Design pass (2027-01-01): one `.card` surface, one heading scale, full-width tabs, one compact status bar; checked on signed-in screens via a scratch instance (temp data dir, admin and learner accounts). Done since (feature/open-items): Learn sticky previous/next card; admin message and assignment forms folded. Inbox left open on purpose. Effects are listed in `docs/architecture.md` §9. Not yet done: 3D-hero WebGL (owner: no Three.js). Browser check of the signed-in pages is in the all-pages plan.
- **Built:** the v2 skill model (`src/lib/skills.ts`, `state.ts`, `progress.ts`, `session.ts`, `migrate.ts`), the hook kernel and its plugins (`src/plugins/`), Stage 1–5 engines, 9 Learn modules, Practice, Report, capstone quiz, hotspot replay, assignments, accounts with admin approval, Google and GitHub sign-in (off until configured), level rules, learning path, admin messages and demo access.
- **Open:** browser verification of Learn Mermaid diagrams, Practice, Report, hotspot replay and the assignment upload and print flows (not yet done). See `docs/architecture.md` §6.
- **Git:** commits and PRs are made by Claude when the user asks (2026-12-31).

## Synced Learner State (`data/user-state.json`)
- **schemaVersion:** `2`, **userId:** `demo`, **startedOn:** `2026-12-28`
- **activeSkill:** `eleven_add`
- **unlocked:** 6 skills; **skills:** 6 entries; **openErrorTags:** 1 entry
- **zeroHintStreak:** 3, **bestZeroHintStreak:** 6

## Decisions (confirmed by user)
- localStorage key `trachtenberg_studio_v1`
- Mastery gate is per skill: ≥ 90% over the last 20 drills of that skill. Mastery unlocks the next skill in `SKILL_ORDER`. Admins can change the gate per stage (`data/rules.json`).
- Storage: SQLite is the current decision (`MMA_STORE=sqlite`, `data/mma.sqlite`). JSON files remain a read-only archive after the cut-over. Single writer process (D7).
- Accounts: the first account, or any email in `ADMIN_EMAILS`, is an approved admin. Other sign-ups wait for admin approval.
- Social sign-in: Google and GitHub, enabled only when the project owner registers the OAuth apps and sets the `OAUTH_*` variables. Apple, Microsoft and Discord are placeholders.
- App renamed to **Mental Math Atelier**. Folder name, `trachtenberg_studio_v1` key and the Trachtenberg method name are unchanged.
- Learn is split into 9 multi-section modules. The user wants the app 100% interactive.
- Leitner boxes (1/2/4/8/16 days). Stage 4 is in scope.

## Spec corrections (CLAUDE.md)
- ×4 own term: `(10 − d) + 5·odd(d)`, not `2(10 − d) + 5·odd(d)`. Pinned by `tests/stage1Rules.test.ts`.
- Storage: CLAUDE.md says JSON files only and no database. The code and the current decision use SQLite behind a flag. Not changed in CLAUDE.md (owned by the user).

## Open (updated)
- Browser-verified: Learn diagrams (stage flow, decision map), daily plan, column-entry toggle and boxes, progress chart mounted, worksheet mounted.
- Not browser-verified: PDF download output, sprint POST, mistake diagnosis flow end to end, assignment upload, and the answer-key PDF option (the list endpoint no longer sends answers).
- Pending: agent QA and functional-review follow-ups (see architecture.md §6).
