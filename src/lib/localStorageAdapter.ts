// Client mirror of the learner state, tied to one user. Versioned key; migrations run on read.
import type { LearnerState } from "@/core/types";
import { migrateState } from "./migrate";

export const LS_KEY = "trachtenberg_studio_v1";

// Versioned mirror: v1 and v2 payloads are both accepted and migrated on read.
export function migrate(raw: unknown): LearnerState | null {
  return migrateState(raw);
}

// The stored envelope names its owner. Old-shape copies (no owner) and another user's copy read as absent.
export function loadMirror(owner: string, storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): LearnerState | null {
  try {
    const raw = storage?.getItem(LS_KEY);
    if (!raw) return null;
    const env = JSON.parse(raw) as { owner?: unknown; state?: unknown };
    if (env.owner !== owner) return null;
    return migrate(env.state);
  } catch {
    return null;
  }
}

export function saveMirror(state: LearnerState, owner: string, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): void {
  storage?.setItem(LS_KEY, JSON.stringify({ owner, state }));
}

export function clearMirror(storage: Pick<Storage, "removeItem"> | undefined = globalThis.localStorage): void {
  storage?.removeItem(LS_KEY);
}
