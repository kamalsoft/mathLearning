// Server-only: one account per demo visitor, seeded from demoSeedState. Expired and excess demo accounts are removed with their sessions and data.
import fs from "node:fs";
import { userDataDir, userFiles, userIdFromDir } from "./apiPaths";
import { writeJsonAtomic } from "./atomicJson";
import { loadAssignments, sweepUploads } from "./assignmentStore";
import { removeUpload } from "./assignmentUpload";
import { demoSeedAttempts, demoSeedState } from "./demo";
import { getDb, sqliteStore } from "./db/connection";
import { clearLearnerState, saveLearnerState } from "./db/repositories/learnerState";
import { clearAttempts, insertAttempt } from "./db/repositories/attempts";
import { clearSessionLogs } from "./db/repositories/sessionLogs";
import { deleteAssignments } from "./db/repositories/assignments";
import { createDemoUser, removeDemoUsers } from "./auth/userStore";
import type { PublicUser } from "./auth/userStore";
import { removeSessionsForUsers } from "./auth/sessions";

export function resetDemoData(userDir: string, now: Date, userId: string): void {
  if (sqliteStore()) {
    const db = getDb();
    const uid = userIdFromDir(userDir);
    db.transaction(() => {
      deleteAssignments(db, uid);
      clearSessionLogs(db, uid);
      clearAttempts(db, uid);
      clearLearnerState(db, uid);
      saveLearnerState(db, uid, demoSeedState(now));
      for (const a of demoSeedAttempts(now, userId)) insertAttempt(db, uid, a);
    })();
    sweepUploads();
    return;
  }
  const files = userFiles(userDir);
  fs.mkdirSync(userDir, { recursive: true });
  // Remove uploads from the previous demo run; an unreadable store has nothing we can clean up safely.
  try {
    for (const rec of loadAssignments(userDir).assignments) for (const s of rec.submissions) if (s.upload) removeUpload(s.upload.file);
  } catch {
    /* corrupt store is overwritten below */
  }
  writeJsonAtomic(files.state, demoSeedState(now));
  writeJsonAtomic(files.attempts, { schemaVersion: 1, attempts: demoSeedAttempts(now, userId) });
  writeJsonAtomic(files.sessionLog, { schemaVersion: 1, sessions: [] });
  writeJsonAtomic(files.assignments, { schemaVersion: 1, assignments: [] });
}

// Creates this visitor's account (named by the visitor when given) and seeds its data. Returns the new account (the caller sets the session cookie).
export async function startDemoVisitor(now: Date, name?: string, saveLead?: (demoUserId: string) => void): Promise<PublicUser> {
  const { user, removed } = await createDemoUser(now, name, saveLead);
  await removeSessionsForUsers(removed);
  // SQLite rows cascade with their user row; JSON folders and upload files are removed here.
  if (sqliteStore()) sweepUploads();
  else for (const id of removed) deleteJsonDemoData(userDataDir(id));
  resetDemoData(userDataDir(user.id), now, user.id);
  return user;
}

// Ends one demo visitor: session, account and data are removed. Used when a demo request finds the account expired.
export async function endDemoVisitor(userId: string): Promise<void> {
  await removeSessionsForUsers([userId]);
  await removeDemoUsers([userId]);
  if (sqliteStore()) sweepUploads();
  else deleteJsonDemoData(userDataDir(userId));
}

function deleteJsonDemoData(userDir: string): void {
  try {
    for (const rec of loadAssignments(userDir).assignments) for (const s of rec.submissions) if (s.upload) removeUpload(s.upload.file);
  } catch {
    /* unreadable store: the folder is removed below anyway */
  }
  fs.rmSync(userDir, { recursive: true, force: true });
}
