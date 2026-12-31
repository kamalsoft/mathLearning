---
name: kinetic-typography
description: Implement expressive, performance-first kinetic typography, variable font animations, split-text reveals, and marquees.
---

# Kinetic Typography Skill

## Implementation Guidelines
- Animate only GPU-composited properties (`transform`, `opacity`, `clip-path`). Avoid animating `font-size`, `letter-spacing`, or `line-height` continuously during scroll or hover.
- For staggered line/word/character reveals, wrap text in an `overflow-hidden` mask and translate from `y: 100%` to `y: 0` with a tight stagger (`30–60ms` for words, `15–25ms` for characters).
- Use `clamp()` for fluid display sizing (e.g., `clamp(2.5rem, 6vw, 5.5rem)`) with tight tracking (`-0.03em` to `-0.04em`) and compact line height (`0.95`–`1.05`).

## Accessibility & Performance
- Always respect `prefers-reduced-motion: reduce` by rendering text statically at `opacity: 1`.
- Preserve screen-reader accessibility: when splitting text into `<span>` elements, add `aria-label` on the parent and `aria-hidden="true"` on split children.