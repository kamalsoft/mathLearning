# Session Context — Mental Math Atelier

> Single source of truth for Claude Code (`memory-management` skill).
> Synced with `data/user-state.json` (only the fields that file holds). Max ~40 lines.

## Snapshot
- **Project:** Mental Math Atelier (Next.js 16 App Router, Tailwind v4, dark mode, JSON-file storage only, no DB)
- **Last Updated:** 2026-12-28
- **Built:** the v2 skill model (`src/lib/skills.ts`, `state.ts`, `progress.ts`, `session.ts`, `migrate.ts`), the hook kernel and 8 plugins (7 client-side plus `JsonStoragePlugin`), Stage 1–5 engines, 9 Learn modules, Practice, Report, capstone quiz and hotspot replay.
- **Open:** browser verification of Learn Mermaid diagrams, Practice, Report and hotspot replay (not yet done). See `docs/architecture.md` §6.
- **Git:** not initialised. The user handles git and will grant access.

## Synced Learner State (`data/user-state.json`)
- **schemaVersion:** `2`, **userId:** `usr_local`
- **activeSkill:** `x2`
- **unlocked:** `["x2"]`
- **skills:** `{}` (no drills yet)
- **openErrorTags:** `{}`

## Decisions (confirmed by user)
- localStorage key `trachtenberg_studio_v1`
- Mastery gate is per skill: ≥ 90% over the last 20 drills of that skill. Mastery unlocks the next skill in `SKILL_ORDER`.
- Single learner `usr_local`. Keep `userId` in the schema for future multi-user.
- App renamed to **Mental Math Atelier**. Folder name, `trachtenberg_studio_v1` key and the Trachtenberg method name are unchanged.
- Learn is split into 9 multi-section modules. The user wants the app 100% interactive.
- Leitner boxes (1/2/4/8/16 days). Stage 4 is in scope.
- No git init by Claude. The user handles git.

## Spec corrections (CLAUDE.md)
- ×4 own term: `(10 − d) + 5·odd(d)`, not `2(10 − d) + 5·odd(d)`. Pinned by `tests/stage1Rules.test.ts`.

## Open (updated)
- Browser-verified: Learn diagrams (stage flow, decision map), daily plan, column-entry toggle and boxes, progress chart mounted, worksheet mounted.
- Not browser-verified: PDF download output, sprint POST, mistake diagnosis flow end to end.
- Pending: agent QA and functional-review follow-ups (see architecture.md §6).

## Open (previous)
- Browser check of Mermaid diagrams, Practice, Report and hotspot replay.
- `data/curriculum-progress.json` is a seed that no code reads.
- Route handlers and atomic writer have no tests yet.
