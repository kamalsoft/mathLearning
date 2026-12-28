---
name: doc-updater
description: Keep architecture docs, stage matrices, JSON data README, and Mermaid diagrams synchronized with code after every feature, hook, or schema change.
---

# Doc Updater Skill

Whenever you modify a plugin, hook, JSON schema, drill generator, quiz formula, or Mermaid diagram, update matching docs in the **same turn**.

## Target Files & Triggers
| Change Made | Doc to Update |
| :--- | :--- |
| `src/core/hookKernel.ts` or `src/plugins/*` | `docs/architecture.md` (hook tap table + plugin diagram) |
| Stage 1–5 rules, gates, or generators | `docs/stages-matrix.md` (formula table + Tier 1–3 Mermaid diagrams) |
| `data/*.json` or `src/app/api/*` | `data/README.md` (schema fields, sample payloads, atomic write flow) |
| Portion 3 scoring or quiz blueprint | `CLAUDE.md` Section 5 (only if weights or thresholds changed) |

## Guardrails
- Keep Mermaid diagrams syntactically valid (`flowchart LR/TD`, quoted labels with `<br/>`).
- Update only affected sections—never rewrite unrelated documentation.
- Confirm doc edits pass a quick link/heading sanity check before closing the turn.