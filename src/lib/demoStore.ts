// Server-only: resets the demo account's data to the seed, so every newcomer starts from the same place.
import fs from "node:fs";
import { userFiles, userIdFromDir } from "./apiPaths";
import { writeJsonAtomic } from "./atomicJson";
import { loadAssignments, sweepUploads } from "./assignmentStore";
import { removeUpload } from "./assignmentUpload";
import { demoSeedAttempts, demoSeedState } from "./demo";
import { getDb, sqliteStore } from "./db/connection";
import { clearLearnerState, saveLearnerState } from "./db/repositories/learnerState";
import { clearAttempts, insertAttempt } from "./db/repositories/attempts";
import { clearSessionLogs } from "./db/repositories/sessionLogs";
import { deleteAssignments } from "./db/repositories/assignments";

export function resetDemoData(userDir: string, now: Date): void {
  if (sqliteStore()) {
    const db = getDb();
    const uid = userIdFromDir(userDir);
    db.transaction(() => {
      deleteAssignments(db, uid);
      clearSessionLogs(db, uid);
      clearAttempts(db, uid);
      clearLearnerState(db, uid);
      saveLearnerState(db, uid, demoSeedState(now));
      for (const a of demoSeedAttempts(now)) insertAttempt(db, uid, a);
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
  writeJsonAtomic(files.attempts, { schemaVersion: 1, attempts: demoSeedAttempts(now) });
  writeJsonAtomic(files.sessionLog, { schemaVersion: 1, sessions: [] });
  writeJsonAtomic(files.assignments, { schemaVersion: 1, assignments: [] });
}
