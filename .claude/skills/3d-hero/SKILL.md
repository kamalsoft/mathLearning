---
name: 3d-hero
description: Build performant, interactive 3D hero sections using React Three Fiber/Three.js, Spline, or CSS 3D transforms with graceful fallbacks.
---

# 3D Hero Skill

## Architecture & Performance
- Lazy-load WebGL scenes (`React.lazy` / dynamic `import()` with `ssr: false`) and render a crisp static poster image or CSS gradient immediately to protect Largest Contentful Paint (LCP).
- Cap pixel ratio with `dpr={[1, 2]}` and pause or throttle rendering when the hero scrolls out of the viewport (`IntersectionObserver`).
- Keep geometry lightweight, compress textures/GLB assets (Draco/Meshopt), and dispose of unused geometries/materials on unmount.

## UX & Accessibility
- Position the primary headline, value proposition, and CTA cleanly in HTML/DOM above the canvas (`pointer-events-none` on overlays, `pointer-events-auto` on buttons) so text remains sharp, selectable, and SEO-friendly.
- Provide a static fallback for `prefers-reduced-motion: reduce` or WebGL context loss.