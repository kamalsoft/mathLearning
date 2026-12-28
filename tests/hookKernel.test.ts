import { describe, expect, it } from "vitest";
import { HookKernel, createKernel, type Plugin } from "@/core/hookKernel";
import { createStudioKernel } from "@/core/studio";
import { stage1RulesPlugin } from "@/plugins/stage1RulesPlugin";
import type { DrillSpec } from "@/core/types";

const mul: DrillSpec = { kind: "mul1", skill: "x9", a: 413 };

describe("HookKernel dispatch", () => {
  it("waterfall threads the value through each tap in order", () => {
    const k = new HookKernel();
    k.tap("onDrillGenerate", "a", (s) => ({ ...s, a: s.kind === "mul1" ? s.a + 1 : 0 }));
    k.tap("onDrillGenerate", "b", (s) => ({ ...s, a: s.kind === "mul1" ? s.a * 2 : 0 }));
    const out = k.run("onDrillGenerate", mul);
    expect(out.kind === "mul1" && out.a).toBe((413 + 1) * 2);
  });

  it("bail returns the first non-undefined result and skips later taps", () => {
    const k = new HookKernel();
    const calls: string[] = [];
    k.tap("onRemediationSelect", "a", () => { calls.push("a"); return undefined; });
    k.tap("onRemediationSelect", "b", (tag) => { calls.push("b"); return { errorTag: tag, diagram: "ut_window", title: "t", hint: "h" }; });
    k.tap("onRemediationSelect", "c", () => { calls.push("c"); return undefined; });
    expect(k.run("onRemediationSelect", "ut_pair_window_error")?.diagram).toBe("ut_window");
    expect(calls).toEqual(["a", "b"]);
  });

  it("basic runs every tap", () => {
    const k = new HookKernel();
    let n = 0;
    k.tap("onSessionPersist", "a", () => { n++; });
    k.tap("onSessionPersist", "b", () => { n++; });
    k.run("onSessionPersist", {} as never);
    expect(n).toBe(2);
  });

  it("loop repeats while a tap returns true, and stops at the cap", () => {
    const k = new HookKernel();
    let n = 0;
    k.tap("onLearnerLoop", "a", () => ++n < 3);
    k.run("onLearnerLoop", {} as never);
    expect(n).toBe(3);

    const runaway = new HookKernel();
    let m = 0;
    runaway.tap("onLearnerLoop", "a", () => { m++; return true; });
    runaway.run("onLearnerLoop", {} as never);
    expect(m).toBe(100);
  });

  it("createKernel applies plugins, and the Stage 1 plugin validates trust-boundary input", () => {
    const kernel = createKernel([stage1RulesPlugin]);
    expect(kernel.run("onDrillGenerate", { kind: "mul1", skill: "x9", a: 413 })).toEqual(mul);
    expect(() => kernel.run("onDrillGenerate", { kind: "mul1", skill: "x9", a: 100000 })).toThrow(RangeError);
  });

  it("a plugin registers itself through apply()", () => {
    const plugin: Plugin = { name: "probe", apply(k) { k.tap("onSessionPersist", this.name, () => {}); } };
    expect(() => createKernel([plugin]).run("onSessionPersist", {} as never)).not.toThrow();
  });

  it("the studio kernel routes every skill family to exactly one grader", () => {
    const k = createStudioKernel();
    const samples: DrillSpec[] = [
      { kind: "mul1", skill: "x2", a: 10 },
      { kind: "mulk", skill: "x25", a: 10 },
      { kind: "add", skill: "eleven_add", addends: [1, 2] },
      { kind: "mod9", skill: "mod9", a: 12, b: 34, claimed: 408 },
      { kind: "ut", skill: "ut_2x2", a: 12, b: 34 },
      { kind: "div", skill: "div_1digit", dividend: 100, divisor: 7 },
      { kind: "square", skill: "square", a: 12 },
      { kind: "complement", skill: "complement", x: 37, digits: 2 },
    ];
    for (const spec of samples) {
      const g = k.run("onAnswerValidate", { spec, submitted: "0", hintsUsed: 0, latencyMs: 0, mod9Confirmed: false });
      expect(g, spec.skill).toBeDefined();
    }
  });
});
