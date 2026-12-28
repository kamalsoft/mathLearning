import type { FaqItem } from "@/lib/faq";

export const FAQ_CATEGORIES = [
  "Getting started",
  "Practice",
  "Assignments",
  "Report",
  "Account",
  "Demo",
] as const;

export type FaqCategory = (typeof FAQ_CATEGORIES)[number];
export type FaqFilterCategory = FaqCategory | "All";

// Pure filter: category first, then a case-insensitive substring match on question and answer.
export function filterFaq(items: readonly FaqItem[], query: string, category: FaqFilterCategory = "All"): FaqItem[] {
  const needle = query.trim().toLowerCase();
  return items.filter((item) => {
    if (category !== "All" && item.category !== category) return false;
    if (!needle) return true;
    return item.q.toLowerCase().includes(needle) || item.a.toLowerCase().includes(needle);
  });
}
