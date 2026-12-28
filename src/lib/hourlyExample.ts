import { mulberry32 } from "./drillGen";
import { multiplyStage1, type Stage1RuleId, type Stage1Trace } from "./stage1Rules";

// Worked-example numbers that change every UTC hour. Same hour + same skill + same digit count
// always gives the same number, so a page shows one stable example for the whole hour.
export const HOUR_MS = 3_600_000;

export function hourIndex(epochMs: number): number {
  return Math.floor(epochMs / HOUR_MS);
}

function seedFor(hour: number, key: string): number {
  let h = 2166136261; // FNV-1a over the key, then mixed with the hour
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (Math.imul(hour, 0x9e3779b1) ^ h) >>> 0;
}

export interface HourlyExample {
  hour: number;
  multiplicand: number;   // e.g. 413 (digits = 3) or 41523 (digits = 5)
  zeroPrefixed: string;   // "0413"
  trace: Stage1Trace;     // computed by the existing Stage 1 engine
  answer: number;         // trace.answer, e.g. 826 for 413 × 2
}

export function exampleFor(date: Date, skill: Stage1RuleId, digits = 3): HourlyExample {
  const hour = hourIndex(date.getTime());
  const rng = mulberry32(seedFor(hour, `${skill}:${digits}`));
  const lo = 10 ** (digits - 1);
  const multiplicand = lo + Math.floor(rng() * 9 * lo); // first digit never 0
  const trace = multiplyStage1(skill, multiplicand);
  return { hour, multiplicand, zeroPrefixed: "0" + multiplicand, trace, answer: trace.answer };
}
