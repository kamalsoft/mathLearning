// Stage 4: squares. Two routes shown side by side:
//  • (a+b)² split: n = 10a + b → n² = 100a² + 20ab + b²  (a = tens part, b = units digit)
//  • numbers ending in 5: n = 10t + 5 → n² = t(t+1)·100 + 25

export interface SquareParts {
  n: number;
  tens: number;          // a
  units: number;         // b
  aSquared: number;
  twoAb: number;
  bSquared: number;
  total: number;
  endsIn5: boolean;
  fiveRoute?: { t: number; tTimesNext: number; hundreds: number; plus25: number; total: number };
}

export function squareParts(n: number): SquareParts {
  if (!Number.isInteger(n) || n < 0) throw new RangeError("n must be a non-negative integer");
  if (n < 10) return { n, tens: 0, units: n, aSquared: 0, twoAb: 0, bSquared: n * n, total: n * n, endsIn5: n === 5 };
  const a = Math.floor(n / 10);
  const b = n % 10;
  const aSquared = a * a;
  const twoAb = 2 * a * b;
  const bSquared = b * b;
  const total = aSquared * 100 + twoAb * 10 + bSquared;
  const endsIn5 = b === 5;
  const fiveRoute = endsIn5
    ? { t: a, tTimesNext: a * (a + 1), hundreds: a * (a + 1) * 100, plus25: 25, total: a * (a + 1) * 100 + 25 }
    : undefined;
  return { n, tens: a, units: b, aSquared, twoAb, bSquared, total, endsIn5, fiveRoute };
}
