// Client mirror of the learner state. Versioned key; migrations run on read.
import type { LearnerState } from "@/core/types";
import { migrateState } from "./migrate";

export const LS_KEY = "trachtenberg_studio_v1";

// Versioned mirror: v1 and v2 payloads are both accepted and migrated on read.
export function migrate(raw: unknown): LearnerState | null {
  return migrateState(raw);
}

export function loadMirror(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): LearnerState | null {
  try {
    const raw = storage?.getItem(LS_KEY);
    return raw ? migrate(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveMirror(state: LearnerState, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): void {
  storage?.setItem(LS_KEY, JSON.stringify(state));
}
