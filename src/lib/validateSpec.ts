import type { DrillSpec } from "@/core/types";

// Range checks for every spec shape. Used by plugins at generation time (trust boundary for API replays).
export function validateSpec(spec: DrillSpec): DrillSpec {
  const int = (n: number, lo: number, hi: number, label: string) => {
    if (!Number.isInteger(n) || n < lo || n > hi) throw new RangeError(`${label} must be an integer ${lo}–${hi}`);
  };
  switch (spec.kind) {
    case "mul1": int(spec.a, 0, 99999, "multiplicand"); break;
    case "mulk": int(spec.a, 0, 9999, "multiplicand"); break;
    case "add":
      if (spec.addends.length < 2 || spec.addends.length > 5) throw new RangeError("addends: 2–5 numbers");
      spec.addends.forEach((n) => int(n, 0, 99999, "addend"));
      break;
    case "mod9": int(spec.a, 1, 999, "a"); int(spec.b, 1, 99, "b"); int(spec.claimed, 0, 999999, "claimed"); break;
    case "ut":
      if (spec.skill === "ut_2x2") { int(spec.a, 10, 99, "a"); int(spec.b, 10, 99, "b"); }
      if (spec.skill === "ut_3x2") { int(spec.a, 100, 999, "a"); int(spec.b, 10, 99, "b"); }
      if (spec.skill === "ut_4x3") { int(spec.a, 1000, 9999, "a"); int(spec.b, 100, 999, "b"); }
      break;
    case "div": int(spec.dividend, 0, 999999, "dividend"); int(spec.divisor, 2, 9, "divisor"); break;
    case "square": int(spec.a, 0, 999, "a"); break;
    case "complement": {
      if (spec.digits !== 2 && spec.digits !== 3) throw new RangeError("digits must be 2 or 3");
      int(spec.x, 1, 10 ** spec.digits - 1, "x");
      break;
    }
  }
  return spec;
}
