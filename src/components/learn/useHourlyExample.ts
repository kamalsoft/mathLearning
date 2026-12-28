"use client";

import { useEffect, useState } from "react";
import { exampleFor, hourIndex, type HourlyExample } from "@/lib/hourlyExample";
import type { Stage1RuleId } from "@/lib/stage1Rules";

// Null until mounted (the clock is client-only), then refreshed when the UTC hour changes.
export function useHourlyExample(skill: Stage1RuleId, digits = 3): HourlyExample | null {
  const [ex, setEx] = useState<HourlyExample | null>(null);
  useEffect(() => {
    let hour = -1;
    const tick = () => {
      const now = new Date();
      const h = hourIndex(now.getTime());
      if (h !== hour) { hour = h; setEx(exampleFor(now, skill, digits)); }
    };
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [skill, digits]);
  return ex;
}
