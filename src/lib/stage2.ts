// Stage 2: Eleven Rule column addition and mod-9 verification.

export const digitSum = (n: number): number => String(Math.abs(n)).split("").reduce((s, c) => s + Number(c), 0);
export const mod9 = (n: number): number => ((n % 9) + 9) % 9;

// Mod-9 cross-check for a product: (A mod 9 × B mod 9) mod 9 must equal the claimed product mod 9.
export function mod9Passes(a: number, b: number, claimed: number): boolean {
  return (mod9(a) * mod9(b)) % 9 === mod9(claimed);
}

export interface ElevenStep {
  digit: number;
  running: number;   // running column sum after adding this digit
  tick: boolean;     // a tick was taken (running reached ≥ 11)
}

// Eleven Rule: keep a running sum; every time it reaches 11, take a tick and subtract 11.
// Total = ticks·11 + remainder, which equals the plain sum.
export function elevenRule(digits: number[]): { ticks: number; remainder: number; total: number; steps: ElevenStep[] } {
  let running = 0;
  let ticks = 0;
  const steps: ElevenStep[] = [];
  for (const d of digits) {
    running += d;
    let tick = false;
    if (running >= 11) {
      ticks += 1;
      running -= 11;
      tick = true;
    }
    steps.push({ digit: d, running, tick });
  }
  return { ticks, remainder: running, total: ticks * 11 + running, steps };
}

export interface AddColumn {
  position: number;        // 0 = units
  digits: number[];        // digits from the addends in this column
  carryIn: number;
  elevenTicks: number;
  colSum: number;          // digits + carry-in
  digitOut: number;
  carryOut: number;
}

// Column addition of several numbers, right to left, with Eleven Rule tick counting.
export function addColumns(addends: number[]): { answer: number; columns: AddColumn[] } {
  if (addends.length === 0 || addends.some((n) => !Number.isInteger(n) || n < 0)) {
    throw new RangeError("addends must be non-negative integers");
  }
  const strs = addends.map((n) => String(n));
  const width = Math.max(...strs.map((s) => s.length));
  const columns: AddColumn[] = [];
  const out: number[] = [];
  let carry = 0;
  for (let p = 0; p < width || carry !== 0; p++) {
    const digits = strs.map((s) => (p < s.length ? Number(s[s.length - 1 - p]) : 0));
    const e = elevenRule([...digits, carry]);   // ticks counted over the column plus carry-in
    const colSum = e.total;
    const digitOut = colSum % 10;
    const carryOut = Math.floor(colSum / 10);
    columns.push({ position: p, digits, carryIn: carry, elevenTicks: e.ticks, colSum, digitOut, carryOut });
    out.push(digitOut);
    carry = carryOut;
  }
  return { answer: Number(out.reverse().join("")), columns };
}
