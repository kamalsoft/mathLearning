// Sessions in data/sessions.json: { schemaVersion: 1, sessions: { [sha256(token)]: { userId, createdAt, expiresAt } } }.
// The raw token only lives in the browser cookie; the file holds its hash.
import { createHash, randomBytes } from "node:crypto";
import type { NextResponse } from "next/server";
import { readJson, StateFileError, writeJsonAtomic } from "../atomicJson";
import { SESSIONS_FILE } from "../apiPaths";
import { effectiveStatus, findUserById, toPublic, type PublicUser } from "./userStore";
import { getDb, sqliteStore } from "../db/connection";
import * as repo from "../db/repositories/sessions";

export const SESSION_COOKIE = "mma_session";
export const SESSION_DAYS = 14;
const MAX_AGE_SECONDS = SESSION_DAYS * 24 * 60 * 60;

interface SessionRecord { userId: string; createdAt: string; expiresAt: string }
interface SessionsFile { schemaVersion: 1; sessions: Record<string, SessionRecord> }

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function load(): SessionsFile {
  const raw = readJson<SessionsFile>(SESSIONS_FILE);
  if (raw === null) return { schemaVersion: 1, sessions: {} };
  if (typeof raw !== "object" || raw.schemaVersion !== 1 || typeof raw.sessions !== "object" || raw.sessions === null) {
    throw new StateFileError(SESSIONS_FILE);
  }
  return raw;
}

// Drops expired records. Returns true if anything was removed, so the caller knows to write.
function prune(file: SessionsFile, now: number): boolean {
  let removed = false;
  for (const [key, rec] of Object.entries(file.sessions)) {
    if (Date.parse(rec.expiresAt) <= now) {
      delete file.sessions[key];
      removed = true;
    }
  }
  return removed;
}

let queue: Promise<unknown> = Promise.resolve();
function serialize<T>(task: () => T): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => undefined);
  return run;
}

export function createSession(userId: string): Promise<string> {
  return serialize(() => {
    const token = randomBytes(32).toString("base64url");
    const now = Date.now();
    if (sqliteStore()) {
      const db = getDb();
      db.transaction(() => {
        repo.pruneSessions(db, new Date(now).toISOString());
        repo.insertSession(db, hashToken(token), userId, new Date(now).toISOString(), new Date(now + MAX_AGE_SECONDS * 1000).toISOString());
      })();
      return token;
    }
    const file = load();
    prune(file, now);
    file.sessions[hashToken(token)] = {
      userId,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + MAX_AGE_SECONDS * 1000).toISOString(),
    };
    writeJsonAtomic(SESSIONS_FILE, file);
    return token;
  });
}

// Returns the signed-in user, or null for an unknown, expired or orphaned session.
export function getSessionUser(token: string): Promise<PublicUser | null> {
  return serialize(() => {
    if (sqliteStore()) {
      const rec = repo.findSession(getDb(), hashToken(token));
      const user = rec && Date.parse(rec.expiresAt) > Date.now() ? findUserById(rec.userId) : undefined;
      return user && effectiveStatus(user) === "approved" ? toPublic(user) : null;
    }
    const file = load();
    const now = Date.now();
    if (prune(file, now)) writeJsonAtomic(SESSIONS_FILE, file);
    const rec = file.sessions[hashToken(token)];
    if (!rec) return null;
    const user = findUserById(rec.userId);
    // A session stops working as soon as the account is no longer approved (for example, rejected by an admin).
    return user && effectiveStatus(user) === "approved" ? toPublic(user) : null;
  });
}

export function destroySession(token: string): Promise<void> {
  return serialize(() => {
    if (sqliteStore()) {
      repo.deleteSession(getDb(), hashToken(token));
      return;
    }
    const file = load();
    const key = hashToken(token);
    if (key in file.sessions) {
      delete file.sessions[key];
      writeJsonAtomic(SESSIONS_FILE, file);
    }
  });
}

export function readSessionToken(request: Request): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === SESSION_COOKIE) return part.slice(eq + 1).trim() || null;
  }
  return null;
}

const cookieBase = () => ({ httpOnly: true, sameSite: "lax" as const, path: "/", secure: process.env.NODE_ENV === "production" });

export function setSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE, token, { ...cookieBase(), maxAge: MAX_AGE_SECONDS });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE, "", { ...cookieBase(), maxAge: 0 });
}

// JSON mode only: drops the sessions of removed demo accounts. SQLite sessions cascade with their user row.
export function removeSessionsForUsers(userIds: string[]): Promise<void> {
  return serialize(() => {
    if (userIds.length === 0) return;
    if (sqliteStore()) {
      const db = getDb();
      db.transaction(() => { for (const id of userIds) repo.deleteSessionsForUser(db, id); }).immediate();
      return;
    }
    const file = load();
    for (const [key, rec] of Object.entries(file.sessions)) if (userIds.includes(rec.userId)) delete file.sessions[key];
    writeJsonAtomic(SESSIONS_FILE, file);
  });
}
