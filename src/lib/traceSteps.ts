import type { DrillSpec } from "@/core/types";
import { STAGE1_RULES, multiplyStage1 } from "./stage1Rules";
import { addColumns, mod9, digitSum, mod9Passes } from "./stage2";
import { utMultiply } from "./utMethod";
import { divideWorking } from "./division";
import { squareParts } from "./squares";
import { factorTrick, complementDigits } from "./stage5";

export interface TraceStep {
  title: string;
  lines: string[];
}

// Turns any spec into step-by-step explanations. Used by steppers (Learn) and hints (Practice).
export function buildSteps(spec: DrillSpec): TraceStep[] {
  switch (spec.kind) {
    case "mul1": {
      const t = multiplyStage1(spec.skill, spec.a);
      const k = STAGE1_RULES[spec.skill].k;
      const steps: TraceStep[] = [{ title: `Prepend 0: ${t.zeroPrefixed}`, lines: [`Work right → left, each digit d with its right neighbor n. Rule ×${k}.`] }];
      for (const c of t.columns) {
        const label = c.position === "right" ? "Rightmost" : c.position === "leading" ? "Leading 0" : "Column";
        steps.push({
          title: `${label}${c.position === "leading" ? "" : ` (d = ${c.digit}${c.position === "right" ? "" : `, n = ${c.neighbor}`})`}`,
          lines: [
            `Formula: ${c.formula}`,
            `= ${c.own}${c.carried ? ` + ${c.carried}` : ""}${c.carryIn ? ` + carry ${c.carryIn}` : ""} = ${c.total}`,
            `Write ${c.digitOut}, carry ${c.carryOut}`,
          ],
        });
      }
      steps.push({ title: `Answer: ${t.answer}`, lines: [`${t.multiplicand} × ${k} = ${t.answer}`] });
      return steps;
    }
    case "mulk": {
      const t = factorTrick(spec.a, spec.skill === "x25" ? 25 : 125);
      const k = spec.skill === "x25" ? 25 : 125;
      const div = k === 25 ? 4 : 8;
      return [
        { title: `Factor ×${k} as ÷${div} × ${k === 25 ? 100 : 1000}`, lines: [`${spec.a} ÷ ${div} = ${t.q} remainder ${t.r}`] },
        { title: "Quotient part", lines: [`${t.q} × ${k === 25 ? 100 : 1000} = ${t.quotientPart}`] },
        { title: "Remainder part", lines: [`${t.r} × ${k} = ${t.remainderPart}`] },
        { title: `Answer: ${t.total}`, lines: [`${t.quotientPart} + ${t.remainderPart} = ${t.total}`] },
      ];
    }
    case "add": {
      const r = addColumns(spec.addends);
      const steps: TraceStep[] = r.columns.map((c) => ({
        title: `Column ${c.position + 1} from the right`,
        lines: [
          `Digits ${c.digits.join(" + ")}${c.carryIn ? ` + carry ${c.carryIn}` : ""}`,
          `Eleven Rule ticks: ${c.elevenTicks} → sum ${c.colSum}`,
          `Write ${c.digitOut}, carry ${c.carryOut}`,
        ],
      }));
      steps.push({ title: `Answer: ${r.answer}`, lines: [spec.addends.join(" + ") + ` = ${r.answer}`] });
      return steps;
    }
    case "mod9": {
      const ok = mod9Passes(spec.a, spec.b, spec.claimed);
      return [
        { title: "Digit sums", lines: [`A = ${spec.a} → digit sum ${digitSum(spec.a)} → mod 9 = ${mod9(spec.a)}`, `B = ${spec.b} → digit sum ${digitSum(spec.b)} → mod 9 = ${mod9(spec.b)}`] },
        { title: "Expected residue", lines: [`(${mod9(spec.a)} × ${mod9(spec.b)}) mod 9 = ${(mod9(spec.a) * mod9(spec.b)) % 9}`] },
        { title: "Claimed product", lines: [`${spec.claimed} → digit sum ${digitSum(spec.claimed)} → mod 9 = ${mod9(spec.claimed)}`, ok ? "Residues match: passes." : "Residues differ: fails."] },
        { title: "Limit", lines: ["mod 9 cannot see digit transpositions or changes of 9. Use it as a filter, not a proof."] },
        { title: `Answer: ${ok ? "pass" : "fail"}`, lines: [`The claimed product ${spec.claimed} ${ok ? "passes" : "fails"} the mod-9 check.`] },
      ];
    }
    case "ut": {
      const t = utMultiply(spec.a, spec.b);
      const steps: TraceStep[] = t.columns.map((c) => ({
        title: `Column ${c.k + 1} from the right`,
        lines: [
          c.pairs.length ? `Pairs (outside → inside): ${c.pairs.map((p) => `${p.a}×${p.b}=${p.p}`).join(" + ")}` : "No pairs",
          `Pair sum ${c.pairSum}${c.carryIn ? ` + carry ${c.carryIn}` : ""} = ${c.total}`,
          `Write ${c.digitOut}, carry ${c.carryOut}`,
        ],
      }));
      steps.push({ title: `Answer: ${t.answer}`, lines: [`${spec.a} × ${spec.b} = ${t.answer}`] });
      return steps;
    }
    case "div": {
      const d = divideWorking(spec.dividend, spec.divisor);
      const steps: TraceStep[] = d.steps.map((s, i) => ({
        title: `Digit ${i + 1}: bring down ${s.digit}`,
        lines: [
          `Working figure = ${s.working}`,
          `${spec.divisor} fits ${s.quotient} times, remainder ${s.remainder}`,
          `NT check: ${s.quotient} × ${spec.divisor} + ${s.remainder} = ${s.working} ${s.check ? "✓" : "✗"}`,
        ],
      }));
      steps.push({ title: `Answer: ${d.quotient} remainder ${d.remainder}`, lines: [`${spec.dividend} ÷ ${spec.divisor} = ${d.quotient} r ${d.remainder}`] });
      return steps;
    }
    case "square": {
      const p = squareParts(spec.a);
      const steps: TraceStep[] = [];
      if (p.endsIn5 && p.fiveRoute) {
        steps.push({ title: "Ends in 5 route", lines: [`t = ${p.fiveRoute.t}; t × (t+1) = ${p.fiveRoute.tTimesNext}`, `Append 25: ${p.fiveRoute.hundreds} + 25 = ${p.fiveRoute.total}`] });
      }
      steps.push({
        title: "(a+b)² split",
        lines: [
          `n = 10a + b with a = ${p.tens}, b = ${p.units}`,
          `a² × 100 = ${p.aSquared} × 100 = ${p.aSquared * 100}`,
          `2ab × 10 = ${p.twoAb} × 10 = ${p.twoAb * 10}`,
          `b² = ${p.bSquared}`,
        ],
      });
      steps.push({ title: `Answer: ${p.total}`, lines: [`${spec.a}² = ${p.total}`] });
      return steps;
    }
    case "complement": {
      const c = complementDigits(spec.x, spec.digits);
      return [
        { title: `Digit rule for ${c.base} − ${spec.x}`, lines: ["Last non-zero digit: 10 − d. Digits to its left: 9 − d. Zeros to its right stay 0."] },
        ...c.rule.map((r) => ({
          title: `Position ${r.position + 1}: digit ${r.digit} (${r.role})`,
          lines: [r.role === "zeros" ? "Write 0" : r.role === "last" ? `10 − ${r.digit} = ${r.written}` : `9 − ${r.digit} = ${r.written}`],
        })),
        { title: `Answer: ${c.total}`, lines: [`${c.base} − ${spec.x} = ${c.total}`] },
      ];
    }
  }
}
