// Stage 3: One-line UT (two-finger) multiplication.
// Columns sweep right to left. Each column adds the products of every digit pair whose
// positions sum to that column (outside pairs first, then inside), plus the carry.
// The units digit is written; the tens carry to the next column.

export interface UtPair { a: number; b: number; p: number; }

export interface UtColumn {
  k: number;               // column index (0 = units)
  pairs: UtPair[];         // outside → inside
  pairSum: number;         // sum of the pair products
  carryIn: number;
  total: number;           // pairSum + carryIn
  digitOut: number;
  carryOut: number;
}

function digitsLS(n: number): number[] {
  return String(n).split("").reverse().map(Number);
}

export function utMultiply(a: number, b: number): { answer: number; columns: UtColumn[] } {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) {
    throw new RangeError("operands must be non-negative integers");
  }
  const A = digitsLS(a);
  const B = digitsLS(b);
  const cols = A.length + B.length - 1;
  const columns: UtColumn[] = [];
  const out: number[] = [];
  let carry = 0;
  for (let k = 0; k < cols || carry !== 0; k++) {
    const pairs: UtPair[] = [];
    // i descends, so the first pair is the outside pair (most significant A digit) and the last is inside.
    for (let i = Math.min(k, A.length - 1); i >= 0; i--) {
      const j = k - i;
      if (j < 0 || j >= B.length) continue;
      pairs.push({ a: A[i], b: B[j], p: A[i] * B[j] });
    }
    const pairSum = pairs.reduce((s, x) => s + x.p, 0);
    const total = pairSum + carry;
    const digitOut = total % 10;
    const carryOut = Math.floor(total / 10);
    columns.push({ k, pairs, pairSum, carryIn: carry, total, digitOut, carryOut });
    out.push(digitOut);
    carry = carryOut;
  }
  return { answer: Number(out.reverse().join("")), columns };
}
