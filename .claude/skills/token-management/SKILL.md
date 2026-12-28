---
name: token-management
description: Keep Claude Code context lean across all Mental Math Atelier stages by reading targeted files, summarizing milestones, and batching edits.
---

# Token Management Skill

Run this skill on every task across **Portion 1 (Learn)**, **Portion 2 (Practice)**, and **Portion 3 (Report)**.

## Rules
1. **Read minimally:** Open only the specific file or line range needed (e.g., a single plugin in `src/plugins/` or `src/lib/reportScoring.ts`). Never dump full `data/*.json` files when the schema is unchanged.
2. **Diff over rewrite:** Apply surgical edits and reference existing exports rather than regenerating entire modules or repeating Mermaid diagrams verbatim.
3. **Batch independent work:** Group parallel file reads, searches, and non-overlapping edits into a single turn.
4. **Compact handoffs:** When a stage or hook milestone completes, replace raw build/test logs with a 3-line summary: files changed, tests passed, next open task.