import type { DrillSpec } from "@/core/types";
import { STAGE1_RULE_IDS, type Stage1RuleId } from "./stage1Rules";
import type { SkillId } from "./skills";

// mulberry32: small seeded PRNG, so tests and replays are deterministic.
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const int = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = <T,>(rng: () => number, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)];

export function generateSpec(skill: SkillId, rng: () => number): DrillSpec {
  if (STAGE1_RULE_IDS.includes(skill as Stage1RuleId)) {
    return { kind: "mul1", skill: skill as Stage1RuleId, a: int(rng, 10000, 99999) };
  }
  switch (skill) {
    case "x25": return { kind: "mulk", skill, a: int(rng, 10, 9999) };
    case "x125": return { kind: "mulk", skill, a: int(rng, 10, 9999) };
    case "eleven_add": {
      const count = int(rng, 2, 4);
      return { kind: "add", skill, addends: Array.from({ length: count }, () => int(rng, 100, 9999)) };
    }
    case "mod9": {
      const a = int(rng, 12, 999);
      const b = int(rng, 12, 99);
      const true_ = a * b;
      // Half the items are true products. The rest are slips that mod 9 catches, and transpositions it cannot.
      const slip = pick(rng, [1, -1, 10, -10, 9, 0] as const);
      const claimed = rng() < 0.5 ? true_ : Math.max(0, true_ + slip);
      return { kind: "mod9", skill, a, b, claimed };
    }
    case "ut_2x2": return { kind: "ut", skill, a: int(rng, 10, 99), b: int(rng, 10, 99) };
    case "ut_3x2": return { kind: "ut", skill, a: int(rng, 100, 999), b: int(rng, 10, 99) };
    case "ut_4x3": return { kind: "ut", skill, a: int(rng, 1000, 9999), b: int(rng, 100, 999) };
    case "div_1digit": return { kind: "div", skill, dividend: int(rng, 100, 99999), divisor: int(rng, 2, 9) };
    case "square": {
      const a = rng() < 0.3 ? 10 * int(rng, 1, 19) + 5 : int(rng, 11, 99);
      return { kind: "square", skill, a };
    }
    case "complement": {
      const digits = rng() < 0.5 ? 2 : 3;
      const base = 10 ** digits;
      return { kind: "complement", skill, x: int(rng, 1, base - 1), digits };
    }
  }
  throw new RangeError(`no generator for skill ${skill}`);
}
