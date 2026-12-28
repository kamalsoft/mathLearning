import path from "node:path";

// MMA_DATA_DIR overrides the folder; the test config points it at a temp directory so tests never touch data/.
// Read at call time too (userDataDir), because some tests mock the constants below and must not reach the real folder.
export const dataDir = (): string => process.env.MMA_DATA_DIR ?? path.join(process.cwd(), "data");
export const DATA_DIR = dataDir();
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads"); // shared by all users; names are random UUIDs
export const USERS_FILE = path.join(DATA_DIR, "users.json");
export const SESSIONS_FILE = path.join(DATA_DIR, "sessions.json");

// Pre-accounts files at the top level. Read only by the migration that copies them into the first admin's folder.
export const STATE_FILE = path.join(DATA_DIR, "user-state.json");
export const ATTEMPTS_FILE = path.join(DATA_DIR, "quiz-attempts.json");
export const SESSION_LOG_FILE = path.join(DATA_DIR, "session-logs.json");
export const ASSIGNMENTS_FILE = path.join(DATA_DIR, "assignments.json");
export const RULES_FILE = path.join(DATA_DIR, "rules.json"); // global, admin-owned level rules
export const PATH_FILE = path.join(DATA_DIR, "path.json"); // global, admin-owned learning path
export const DEMO_ACCESS_FILE = path.join(DATA_DIR, "demo-access.json"); // global, admin-owned demo section switches
export const MESSAGES_FILE = path.join(DATA_DIR, "messages.json"); // global admin messages

export function userDataDir(userId: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error("invalid user id");
  return path.join(dataDir(), "users", userId);
}

// Per-user file paths inside a user's data directory.
export function userFiles(dir: string) {
  return {
    state: path.join(dir, "user-state.json"),
    attempts: path.join(dir, "quiz-attempts.json"),
    sessionLog: path.join(dir, "session-logs.json"),
    assignments: path.join(dir, "assignments.json"),
  };
}

// The user id is the folder name (userDataDir); the SQLite store keys rows by it.
export function userIdFromDir(dir: string): string {
  const id = path.basename(dir);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("invalid user directory");
  return id;
}
