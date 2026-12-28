// Stage 4: single-digit division by working figure, with the NT check (q·n + r = working figure).

export interface DivStep {
  digit: number;        // dividend digit brought down
  working: number;      // previous remainder × 10 + digit
  quotient: number;     // floor(working / n)
  remainder: number;    // working − quotient × n
  check: boolean;       // quotient × n + remainder === working
}

export function divideWorking(dividend: number, divisor: number): { quotient: number; remainder: number; steps: DivStep[] } {
  if (!Number.isInteger(dividend) || dividend < 0) throw new RangeError("dividend must be a non-negative integer");
  if (!Number.isInteger(divisor) || divisor < 2 || divisor > 9) throw new RangeError("divisor must be 2–9");
  const steps: DivStep[] = [];
  let r = 0;
  const qDigits: number[] = [];
  for (const ch of String(dividend)) {
    const digit = Number(ch);
    const working = r * 10 + digit;
    const q = Math.floor(working / divisor);
    r = working - q * divisor;
    qDigits.push(q);
    steps.push({ digit, working, quotient: q, remainder: r, check: q * divisor + r === working });
  }
  return { quotient: Number(qDigits.join("")), remainder: r, steps };
}
