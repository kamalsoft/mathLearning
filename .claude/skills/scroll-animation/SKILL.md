---
name: scroll-animation
description: Implement smooth scroll-triggered reveals, parallax depth, and scroll-linked progress effects using Framer Motion, GSAP ScrollTrigger, or CSS scroll-driven animations.
---

# Scroll Animation Skill

## Best Practices
- Trigger below-the-fold reveals with `viewport={{ once: true, amount: 0.2 }}` (Framer Motion) or `IntersectionObserver` so elements never flicker or disappear when scrolling back up.
- Keep reveal travel distances subtle (`y: 16px` to `32px`) with durations between `400ms` and `700ms` using natural deceleration (`[0.22, 1, 0.36, 1]`).
- Use scroll-linked transforms (`useScroll` + `useTransform`, or CSS `animation-timeline: view()`) strictly for `transform` and `opacity`.

## Guardrails
- Never lock native scrolling or hide critical content at `opacity: 0` if JavaScript fails to load.
- Disable parallax offsets and large translations under `prefers-reduced-motion: reduce`.