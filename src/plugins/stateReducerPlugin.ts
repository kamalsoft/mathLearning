import type { Plugin } from "@/core/hookKernel";
import { reduceProgress } from "@/lib/progress";

// onStateReduce (Waterfall): Leitner boxes, 20-drill mastery window, unlocks, error counts.
export const stateReducerPlugin: Plugin = {
  name: "StateReducerPlugin",
  apply(kernel) {
    kernel.tap("onStateReduce", this.name, (ev) => reduceProgress(ev, ev.rules, ev.path));
  },
};
