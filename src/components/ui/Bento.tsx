import type { ReactNode } from "react";
import { spanClass, type BentoSpan } from "@/lib/bento";

// Grid of cards: side by side from md up, one column on phones.
export function Bento({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`grid grid-cols-1 items-start gap-4 md:grid-cols-6 ${className}`.trim()}>{children}</div>;
}

// One glass card in the grid. `span` sets its width from md up.
export function BentoCard({ span = "wide", children, className = "" }: { span?: BentoSpan; children: ReactNode; className?: string }) {
  return <div className={`card min-w-0 p-5 ${spanClass(span)} ${className}`.trim()}>{children}</div>;
}
