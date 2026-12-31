---
name: bento-grid
description: Build responsive, asymmetric Bento Grid layouts for dashboards, feature showcases, and landing pages using CSS Grid and Tailwind CSS.
---

# Bento Grid Layout Skill

## Core Architecture
- Use CSS Grid (`grid-cols-1 md:grid-cols-3 lg:grid-cols-4`) with consistent gaps (`gap-4` or `gap-6`) and uniform outer container padding.
- Establish clear visual hierarchy through varied spanning:
  - Hero card: `md:col-span-2 md:row-span-2`
  - Wide feature card: `md:col-span-2`
  - Standard/metric card: `col-span-1`
- Use `auto-rows-[minmax(180px,auto)]` so cards align cleanly without awkward vertical clipping.

## Design Rules
- Keep a unified border radius (`rounded-2xl` or `rounded-3xl`) and subtle 1px borders (`border-white/10` on dark, `border-black/5` on light).
- Limit each card to **one primary focal point** (a metric, visual, interactive widget, or concise heading + short copy).
- Collapse cleanly to a single column on mobile while preserving logical reading order.