// Stage 1 Trachtenberg rules: right-to-left neighbor engine.
// Each rule k splits k*d into units U(d) (stays in its column) and tens T(d) (carried to the
// column on its LEFT, where it is read as the "neighbor" term). Identity: k*d = U(d) + 10*T(d).
// Column raw value = U(own digit) + T(right neighbor). The leading 0 column has no own term.

export type Stage1RuleId = "x2" | "x11" | "x12" | "x5" | "x6" | "x7" | "x9" | "x8" | "x4" | "x3";
export type Stage1Tier = "tier_1_additive" | "tier_2_half_neighbor" | "tier_3_subtraction";

export interface Stage1Rule {
  id: Stage1RuleId;
  k: number;
  tier: Stage1Tier;
  U: (d: number) => number;
  T: (d: number) => number;
  // Human-readable column formulas (shown on Learn cards and in traces).
  // Corrected from CLAUDE.md §2.2/§5: x4 own term is (10 − d) + 5·odd, not 2(10 − d) + 5·odd.
  formula: { right: string; middle: string; leading: string };
}

const odd5 = (d: number) => (d % 2 === 1 ? 5 : 0);
const half = (d: number) => Math.floor(d / 2);

export const STAGE1_RULES: Record<Stage1RuleId, Stage1Rule> = {
  x2: { id: "x2", k: 2, tier: "tier_1_additive", U: (d) => 2 * d, T: () => 0,
    formula: { right: "2d", middle: "2d + carry", leading: "carry" } },
  x11: { id: "x11", k: 11, tier: "tier_1_additive", U: (d) => d, T: (d) => d,
    formula: { right: "d", middle: "d + n + carry", leading: "n + carry" } },
  x12: { id: "x12", k: 12, tier: "tier_1_additive", U: (d) => 2 * d, T: (d) => d,
    formula: { right: "2d", middle: "2d + n + carry", leading: "n + carry" } },
  x5: { id: "x5", k: 5, tier: "tier_2_half_neighbor", U: (d) => odd5(d), T: (d) => half(d),
    formula: { right: "5·odd(d)", middle: "floor(n/2) + 5·odd(d) + carry", leading: "floor(n/2) + carry" } },
  x6: { id: "x6", k: 6, tier: "tier_2_half_neighbor", U: (d) => d + odd5(d), T: (d) => half(d),
    formula: { right: "d + 5·odd(d)", middle: "d + floor(n/2) + 5·odd(d) + carry", leading: "floor(n/2) + carry" } },
  x7: { id: "x7", k: 7, tier: "tier_2_half_neighbor", U: (d) => 2 * d + odd5(d), T: (d) => half(d),
    formula: { right: "2d + 5·odd(d)", middle: "2d + floor(n/2) + 5·odd(d) + carry", leading: "floor(n/2) + carry" } },
  x9: { id: "x9", k: 9, tier: "tier_3_subtraction", U: (d) => 10 - d, T: (d) => d - 1,
    formula: { right: "10 − d", middle: "(9 − d) + n + carry", leading: "n − 1 + carry" } },
  x8: { id: "x8", k: 8, tier: "tier_3_subtraction", U: (d) => 2 * (10 - d), T: (d) => d - 2,
    formula: { right: "2(10 − d)", middle: "2(9 − d) + n + carry", leading: "n − 2 + carry" } },
  x4: { id: "x4", k: 4, tier: "tier_3_subtraction", U: (d) => 10 - d + odd5(d), T: (d) => half(d) - 1,
    formula: { right: "(10 − d) + 5·odd(d)", middle: "(9 − d) + floor(n/2) + 5·odd(d) + carry", leading: "floor(n/2) − 1 + carry" } },
  x3: { id: "x3", k: 3, tier: "tier_3_subtraction", U: (d) => 2 * (10 - d) + odd5(d), T: (d) => half(d) - 2,
    formula: { right: "2(10 − d) + 5·odd(d)", middle: "2(9 − d) + floor(n/2) + 5·odd(d) + carry", leading: "floor(n/2) − 2 + carry" } },
};

export const STAGE1_RULE_IDS = Object.keys(STAGE1_RULES) as Stage1RuleId[];

export interface ColumnTrace {
  position: "right" | "middle" | "leading";
  digit: number;        // own digit (0 for the leading 0 column)
  neighbor: number;     // digit on the right (0 when none)
  formula: string;
  own: number;          // U(own digit), 0 for leading column
  carried: number;      // T(right neighbor), 0 for rightmost column
  carryIn: number;
  total: number;        // own + carried + carryIn
  digitOut: number;     // total mod 10
  carryOut: number;     // floor(total / 10)
}

export interface Stage1Trace {
  rule: Stage1RuleId;
  multiplicand: number;
  zeroPrefixed: string;   // e.g. "0413" framing
  columns: ColumnTrace[]; // processed right → left, leading 0 column last
  answer: number;
}

export function multiplyStage1(rule: Stage1RuleId, multiplicand: number): Stage1Trace {
  if (!Number.isInteger(multiplicand) || multiplicand < 0) {
    throw new RangeError("multiplicand must be a non-negative integer");
  }
  const r = STAGE1_RULES[rule];
  const s = String(multiplicand);
  const ls = s.split("").reverse().map(Number); // ls[0] = units digit
  const m = ls.length;
  const columns: ColumnTrace[] = [];
  const outDigits: number[] = [];
  let carry = 0;

  // j = m is the leading 0 column; j > m only runs while a carry is still pending.
  for (let j = 0; j <= m || carry !== 0; j++) {
    const digit = j < m ? ls[j] : 0;
    const neighbor = j >= 1 && j <= m ? ls[j - 1] : 0;
    const position: ColumnTrace["position"] = j === 0 ? "right" : j >= m ? "leading" : "middle";
    const own = j < m ? r.U(digit) : 0;          // the leading 0 has no own term
    const carried = j >= 1 ? r.T(neighbor) : 0;  // rightmost column has no neighbor
    const total = own + carried + carry;
    const digitOut = ((total % 10) + 10) % 10;
    const carryOut = Math.floor(total / 10);
    columns.push({
      position, digit, neighbor,
      formula: j <= m ? r.formula[position] : "carry",
      own, carried, carryIn: carry, total, digitOut, carryOut,
    });
    outDigits.push(digitOut);
    carry = carryOut;
  }

  const answer = Number(outDigits.reverse().join("").replace(/^0+(?=\d)/, ""));
  return {
    rule,
    multiplicand,
    zeroPrefixed: "0" + s,
    columns,
    answer,
  };
}
