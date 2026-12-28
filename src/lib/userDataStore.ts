// Per-learner data (state, quiz attempts, drill log). Each function picks the JSON files or SQLite by MMA_STORE.
// Routes call these; they never touch files or SQL themselves. Argument is the user's data directory (userDataDir).
import { createKernel } from "@/core/hookKernel";
import type { LearnerState } from "@/core/types";
import { jsonStoragePlugin } from "@/plugins/jsonStoragePlugin";
import { readJson, writeJsonAtomic } from "./atomicJson";
import { userFiles, userIdFromDir } from "./apiPaths";
import type { AttemptSummary } from "./reportScoring";
import { getDb, sqliteStore } from "./db/connection";
import { getLearnerState, saveLearnerState } from "./db/repositories/learnerState";
import { insertAttempt, listAttempts } from "./db/repositories/attempts";
import { insertSessionLog, type SessionLogEntry } from "./db/repositories/sessionLogs";
import { guardConstraints } from "./db/errors";

export const ATTEMPTS_KEEP = 200;
export const SESSION_LOG_KEEP = 500;

// Stored state as found: a LearnerState in SQLite, the raw file content in JSON (callers run migrateState on it).
// Null when there is none. Throws StateFileError on an unreadable JSON file.
export function readStoredState(userDir: string): unknown {
  if (sqliteStore()) return getLearnerState(getDb(), userIdFromDir(userDir));
  return readJson<unknown>(userFiles(userDir).state);
}

// Saves a v2 state. Throws StaleStateError (SQLite) when the stored copy is newer; StoreValidationError on a bad value.
export function persistLearnerState(userDir: string, state: LearnerState): void {
  if (sqliteStore()) {
    guardConstraints(() => saveLearnerState(getDb(), userIdFromDir(userDir), state));
    return;
  }
  createKernel([jsonStoragePlugin(userDir)]).run("onSessionPersist", state);
}

// Oldest first.
export function readAttempts(userDir: string): AttemptSummary[] {
  if (sqliteStore()) return listAttempts(getDb(), userIdFromDir(userDir));
  return readJson<{ attempts?: AttemptSummary[] }>(userFiles(userDir).attempts)?.attempts ?? [];
}

export function appendAttempt(userDir: string, summary: AttemptSummary): void {
  if (sqliteStore()) {
    guardConstraints(() => insertAttempt(getDb(), userIdFromDir(userDir), summary));
    return;
  }
  const files = userFiles(userDir);
  const file = readJson<{ schemaVersion: 1; attempts: AttemptSummary[] }>(files.attempts) ?? { schemaVersion: 1, attempts: [] };
  file.attempts = [...file.attempts, summary].slice(-ATTEMPTS_KEEP);
  writeJsonAtomic(files.attempts, file);
}

export function appendSessionLog(userDir: string, entry: SessionLogEntry): void {
  if (sqliteStore()) {
    guardConstraints(() => insertSessionLog(getDb(), userIdFromDir(userDir), entry));
    return;
  }
  const logFile = userFiles(userDir).sessionLog;
  const file = readJson<{ schemaVersion: 1; sessions: unknown[] }>(logFile) ?? { schemaVersion: 1, sessions: [] };
  file.sessions = [...file.sessions, entry].slice(-SESSION_LOG_KEEP);
  writeJsonAtomic(logFile, file);
}
