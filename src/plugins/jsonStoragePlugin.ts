import path from "node:path";
import type { Plugin } from "@/core/hookKernel";
import { writeJsonAtomic } from "@/lib/atomicJson";

// onSessionPersist (Basic): atomic JSON write of the learner state (server side only).
export function jsonStoragePlugin(dataDir: string): Plugin {
  return {
    name: "JsonStoragePlugin",
    apply(kernel) {
      kernel.tap("onSessionPersist", this.name, (state) => {
        writeJsonAtomic(path.join(dataDir, "user-state.json"), state);
      });
    },
  };
}
