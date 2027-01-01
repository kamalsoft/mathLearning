// Column spans for the 6-column bento grid from md up. Phones show one column, in reading order.
export type BentoSpan = "hero" | "wide" | "half" | "third";

// Literal class names so Tailwind picks them up.
const SPAN: Record<BentoSpan, string> = {
  hero: "md:col-span-4",
  wide: "md:col-span-6",
  half: "md:col-span-3",
  third: "md:col-span-2",
};

export function spanClass(span: BentoSpan): string {
  return SPAN[span];
}
