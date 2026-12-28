---
name: memory-management
description: Persist concise architectural decisions, stage progress, and active errorTags in docs/memory/session-context.md synced with data/user-state.json.
---

# Memory Management Skill

Maintain a single lightweight source of truth in `docs/memory/session-context.md` across every session and stage.

## Workflow
1. **Session start:** Read `docs/memory/session-context.md` first (before scanning source folders).
2. **State sync:** After any drill/quiz/schema change, keep these fields aligned with `data/user-state.json`:
   - `activeStage` & `activeRule`
   - `unlockedRules`
   - `openErrorTags` (top 3 by count)
   - `lastCompletedPortion` (1: Learn | 2: Practice | 3: Report)
   - `pendingDecisions` (plugin hooks, JSON schema migrations, UI blockers)
3. **Prune stale notes:** Cap `session-context.md` at ~40 lines; delete resolved bugs and superseded design notes once committed.
4. **No fabrication:** Record only verified state read from files or test output—never assume a rule is unlocked or a test passed.