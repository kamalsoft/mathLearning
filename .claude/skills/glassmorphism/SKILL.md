---
name: glassmorphism
description: Create accessible, layered glassmorphism surfaces with backdrop blur, subtle borders, and high-contrast typography.
---

# Glassmorphism Skill

## Surface Recipe
- Apply semi-transparent backgrounds paired with blur:
  - Dark mode: `bg-white/5 backdrop-blur-xl border border-white/10`
  - Light mode: `bg-white/60 backdrop-blur-xl border border-white/40`
- Add a faint inner top highlight (`shadow-[inset_0_1px_0_0_rgba(255,255,255,0.15)]`) to simulate edge refraction.
- Ensure rich, colorful gradients, imagery, or subtle noise meshes sit *behind* the glass surface—flat backgrounds flatten the effect.

## Readability & Performance
- Verify text contrast meets at least WCAG AA (`4.5:1` for body text). Increase background opacity if content behind the glass is busy.
- Limit simultaneous large `backdrop-filter` layers on a single viewport to avoid GPU throttling on mobile devices.