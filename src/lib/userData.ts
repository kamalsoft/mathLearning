// Server-only: reads one learner's files (state, quiz attempts, assignments) for admin views. Missing files = empty.
import { StateFileError } from "./atomicJson";
import { loadAssignments } from "./assignmentStore";
import { readAttempts, readStoredState } from "./userDataStore";
import { migrateState } from "./migrate";
import type { LearnerState } from "@/core/types";
import type { AssignmentStore } from "./assignmentTypes";
import type { AttemptSummary } from "./reportScoring";

export interface UserData { state: LearnerState | null; attempts: AttemptSummary[]; assignments: AssignmentStore }

export function loadUserData(userDir: string): UserData {
  const raw = readStoredState(userDir);
  let state: LearnerState | null = null;
  if (raw !== null) {
    state = migrateState(raw);
    if (!state) throw new StateFileError("user-state.json");
  }
  return { state, attempts: readAttempts(userDir), assignments: loadAssignments(userDir) };
}
