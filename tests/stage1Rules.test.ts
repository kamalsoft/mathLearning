import { describe, expect, it } from "vitest";
import { STAGE1_RULES, STAGE1_RULE_IDS, multiplyStage1 } from "@/lib/stage1Rules";

describe("Stage 1 rule identities", () => {
  it.each(STAGE1_RULE_IDS)("%s: k·d = U(d) + 10·T(d) for every digit", (id) => {
    const r = STAGE1_RULES[id];
    for (let d = 0; d <= 9; d++) expect(r.U(d) + 10 * r.T(d)).toBe(r.k * d);
  });
});

describe("Stage 1 multiplication matches arithmetic", () => {
  const edges = [0, 1, 9, 10, 99, 100, 999, 1000, 9999, 10000, 41523, 99999, 90909, 10101];
  let seed = 12345;
  const random = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % 100000;
  };
  const samples = [...edges, ...Array.from({ length: 300 }, random)];

  it.each(STAGE1_RULE_IDS)("%s on edge and random 5-digit inputs", (id) => {
    const k = STAGE1_RULES[id].k;
    for (const n of samples) expect(multiplyStage1(id, n).answer, `${id} × ${n}`).toBe(n * k);
  });

  it("produces the zero-prefixed framing and right-to-left columns", () => {
    const t = multiplyStage1("x9", 413);
    expect(t.zeroPrefixed).toBe("0413");
    expect(t.columns.map((c) => c.position)).toEqual(["right", "middle", "middle", "leading"]);
    expect(t.answer).toBe(3717);
  });

  it("uses the corrected x4 right-column formula: 4×1 gives 4, not 3", () => {
    expect(multiplyStage1("x4", 1).answer).toBe(4);
    expect(STAGE1_RULES.x4.formula.right).toBe("(10 − d) + 5·odd(d)");
  });

  it("rejects negative and non-integer inputs", () => {
    expect(() => multiplyStage1("x2", -1)).toThrow(RangeError);
    expect(() => multiplyStage1("x2", 1.5)).toThrow(RangeError);
  });
});
