---
name: micro-interactions
description: Design crisp, tactile micro-interactions for buttons, toggles, cards, forms, and navigation states.
---

# Micro-interactions Skill

## Interaction Patterns
- **Buttons:** Subtle hover lift/glow and a tactile press feedback (`active:scale-[0.97]`).
- **State changes:** Smooth `150–250ms` transitions for hover, focus, active tabs (shared layout `layoutId` underline/pill), and toggle switches.
- **Loading & Success:** Morph submit buttons cleanly into spinner/checkmark states instead of abruptly swapping text or jumping layout width.

## Restraint & Accessibility
- Reserve spring physics (`stiffness: 400, damping: 30`) for direct user-initiated actions (drag, press, toggle) rather than passive elements.
- Always pair hover interactions with visible `:focus-visible` keyboard rings.
- Avoid blocking user input while an animation finishes.