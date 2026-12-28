// Stage 5: factoring tricks and complements.
//  ×25  = ÷4 × 100  →  25n = 100·⌊n/4⌋ + 25·(n mod 4)
//  ×125 = ÷8 × 1000 →  125n = 1000·⌊n/8⌋ + 125·(n mod 8)
//  complement: 10ᵏ − x, digit rule: last non-zero digit is 10−d, every digit before it is 9−d.

export function factorTrick(n: number, k: 25 | 125): { q: number; r: number; quotientPart: number; remainderPart: number; total: number } {
  if (!Number.isInteger(n) || n < 0) throw new RangeError("n must be a non-negative integer");
  const div = k === 25 ? 4 : 8;
  const mult = k === 25 ? 100 : 1000;
  const q = Math.floor(n / div);
  const r = n % div;
  const quotientPart = q * mult;
  const remainderPart = r * k;
  return { q, r, quotientPart, remainderPart, total: quotientPart + remainderPart };
}

export function complementDigits(x: number, digits: 2 | 3): { base: number; total: number; rule: { position: number; digit: number; written: number; role: "last" | "other" | "zeros" }[] } {
  const base = 10 ** digits;
  if (!Number.isInteger(x) || x < 1 || x >= base) throw new RangeError(`x must be 1–${base - 1}`);
  const s = String(x).padStart(digits, "0");
  const total = base - x;
  // Digit rule from the right: the last non-zero digit becomes 10−d, zeros stay 0, all digits left of it become 9−d.
  let lastNonZero = -1;
  for (let i = digits - 1; i >= 0; i--) if (Number(s[i]) !== 0) { lastNonZero = i; break; }
  const rule = s.split("").map((ch, i) => {
    const d = Number(ch);
    if (lastNonZero === -1) return { position: i, digit: d, written: 0, role: "zeros" as const };
    if (i > lastNonZero) return { position: i, digit: d, written: 0, role: "zeros" as const };
    if (i === lastNonZero) return { position: i, digit: d, written: 10 - d, role: "last" as const };
    return { position: i, digit: d, written: 9 - d, role: "other" as const };
  });
  return { base, total, rule };
}
