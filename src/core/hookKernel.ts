// Intuit-Hooks-style host kernel. Plugins tap typed hooks; the kernel dispatches by hook kind.
//   basic     : every tap runs, return ignored
//   waterfall : each tap receives the previous tap's output (value in, value out)
//   bail      : taps run in order; the first non-undefined return wins
//   loop      : the chain repeats while any tap returns true (capped to avoid runaway loops)

import type { DrillSpec, AnswerInput, Grade, LearnerState, ErrorTag, RemediationCard, ReduceEvent } from "./types";

export interface HookContracts {
  onDrillGenerate: { kind: "waterfall"; payload: DrillSpec; result: DrillSpec };
  onAnswerValidate: { kind: "bail"; payload: AnswerInput; result: Grade };
  onStateReduce: { kind: "waterfall"; payload: ReduceEvent; result: ReduceEvent };
  onRemediationSelect: { kind: "bail"; payload: ErrorTag; result: RemediationCard };
  onSessionPersist: { kind: "basic"; payload: LearnerState; result: void };
  onLearnerLoop: { kind: "loop"; payload: LearnerState; result: void };
}

export type HookName = keyof HookContracts;
export type HookKind = HookContracts[HookName]["kind"];

export const HOOK_KINDS = {
  onDrillGenerate: "waterfall",
  onAnswerValidate: "bail",
  onStateReduce: "waterfall",
  onRemediationSelect: "bail",
  onSessionPersist: "basic",
  onLearnerLoop: "loop",
} as const satisfies { [N in HookName]: HookKind };

type Payload<N extends HookName> = HookContracts[N]["payload"];
type Result<N extends HookName> = HookContracts[N]["result"];

export type Tap<N extends HookName> = HookContracts[N]["kind"] extends "waterfall"
  ? (value: Payload<N>) => Payload<N>
  : HookContracts[N]["kind"] extends "bail"
    ? (payload: Payload<N>) => Result<N> | undefined
    : HookContracts[N]["kind"] extends "loop"
      ? (payload: Payload<N>) => boolean
      : (payload: Payload<N>) => void;

export interface Plugin {
  name: string;
  apply(kernel: HookKernel): void;
}

const LOOP_LIMIT = 100;

export class HookKernel {
  private readonly taps: { [N in HookName]?: { plugin: string; fn: Tap<N> }[] } = {};

  tap<N extends HookName>(hook: N, plugin: string, fn: Tap<N>): void {
    const list = (this.taps[hook] ??= []) as { plugin: string; fn: Tap<N> }[];
    list.push({ plugin, fn });
  }

  register(plugins: Plugin[]): this {
    for (const p of plugins) p.apply(this);
    return this;
  }

  run<N extends HookName>(hook: N, payload: Payload<N>): Result<N> {
    const list = (this.taps[hook] ?? []) as { plugin: string; fn: Tap<N> }[];
    switch (HOOK_KINDS[hook]) {
      case "waterfall": {
        let value = payload;
        for (const { fn } of list) value = (fn as (v: Payload<N>) => Payload<N>)(value);
        return value as Result<N>;
      }
      case "bail": {
        for (const { fn } of list) {
          const out = (fn as (p: Payload<N>) => Result<N> | undefined)(payload);
          if (out !== undefined) return out as Result<N>;
        }
        return undefined as Result<N>;
      }
      case "loop": {
        for (let i = 0; i < LOOP_LIMIT; i++) {
          const again = list.some(({ fn }) => (fn as (p: Payload<N>) => boolean)(payload));
          if (!again) break;
        }
        return undefined as Result<N>;
      }
      case "basic":
        for (const { fn } of list) (fn as (p: Payload<N>) => void)(payload);
        return undefined as Result<N>;
    }
  }
}

export function createKernel(plugins: Plugin[]): HookKernel {
  return new HookKernel().register(plugins);
}
