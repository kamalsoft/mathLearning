import type { DrillSpec } from "@/core/types";
import { STAGE1_RULES } from "./stage1Rules";

export function promptText(spec: DrillSpec): string {
  switch (spec.kind) {
    case "mul1": return `${spec.a} × ${STAGE1_RULES[spec.skill].k}   (prepend 0, work right → left)`;
    case "mulk": return `${spec.a} × ${spec.skill === "x25" ? 25 : 125}`;
    case "add": return spec.addends.join(" + ");
    case "mod9": return `Does ${spec.claimed} pass the mod-9 check for ${spec.a} × ${spec.b}?`;
    case "ut": return `${spec.a} × ${spec.b}`;
    case "div": return `${spec.dividend} ÷ ${spec.divisor}   (quotient and remainder)`;
    case "square": return `${spec.a}²`;
    case "complement": return `${10 ** spec.digits} − ${spec.x}`;
  }
}

export type AnswerMode = "verdict" | "pair" | "number";
export function answerMode(spec: DrillSpec): AnswerMode {
  if (spec.kind === "mod9") return "verdict";
  if (spec.kind === "div") return "pair";
  return "number";
}

// Only product and sum answers are verified by the mod-9 panel. Division uses its own NT check.
export function needsMod9Panel(spec: DrillSpec): boolean {
  return spec.kind === "mul1" || spec.kind === "mulk" || spec.kind === "add" || spec.kind === "ut" || spec.kind === "square";
}

// Lines for the mod-9 panel: the residues the learner must compare with the answer.
export function mod9PanelLines(spec: DrillSpec): string[] {
  const m = (n: number) => `${n} → digit sum ${digitSumOf(n)} → mod 9 = ${n % 9 === 0 && n !== 0 ? 9 : n % 9}`;
  if (spec.kind === "add") {
    const residue = spec.addends.reduce((s, n) => s + (n % 9), 0) % 9;
    return [`Addends: ${spec.addends.join(", ")}`, `Sum of their residues mod 9 = ${residue === 0 ? 9 : residue}`];
  }
  const [a, b] = factorsOf(spec);
  return [`A: ${m(a)}`, `B: ${m(b)}`, `Expected answer residue = (A × B) mod 9`];
}

export function factorsOf(spec: DrillSpec): [number, number] {
  switch (spec.kind) {
    case "mul1": return [spec.a, STAGE1_RULES[spec.skill].k];
    case "mulk": return [spec.a, spec.skill === "x25" ? 25 : 125];
    case "ut": return [spec.a, spec.b];
    case "square": return [spec.a, spec.a];
    case "mod9": return [spec.a, spec.b];
    default: return [0, 0];
  }
}

function digitSumOf(n: number): number {
  return String(Math.abs(n)).split("").reduce((s, c) => s + Number(c), 0);
}
