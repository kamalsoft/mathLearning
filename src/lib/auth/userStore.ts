// Accounts in data/users.json: { schemaVersion: 1, users: User[] }. Writes run through one promise queue.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readJson, StateFileError, writeJsonAtomic } from "../atomicJson";
import { ASSIGNMENTS_FILE, ATTEMPTS_FILE, SESSION_LOG_FILE, STATE_FILE, USERS_FILE, dataDir, userDataDir } from "../apiPaths";
import { hashPassword, PASSWORD_MAX, PASSWORD_MIN } from "./password";
import { randomBytes } from "node:crypto";
import { getDb, inTransaction, sqliteStore, type Db } from "../db/connection";
import { ImportError, importJson } from "../db/importJson";
import * as repo from "../db/repositories/users";
import type { OAuthProvider } from "./oauthConfig";
import { DEFAULT_THEME, isThemeChoice, type ThemeChoice } from "../theme";

export type Role = "admin" | "learner";
export const AGE_BANDS = ["under-13", "13-17", "18-24", "25-44", "45+"] as const;
export const STUDY_LEVELS = ["school", "college", "professional", "self-taught", "other"] as const;

export interface Profile {
  ageBand: (typeof AGE_BANDS)[number];
  studyLevel: (typeof STUDY_LEVELS)[number];
  goal: string;
  dailyMinutes: number;
  timezone: string;
  reminders: boolean;
}

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  profile: Profile;
  createdAt: string;
  // Optional so accounts written before approvals load unchanged: missing status = approved.
  status?: UserStatus;
  group?: string | null;
  isDemo?: boolean;
  lastSignInAt?: string | null;
  // Social sign-in: linked provider accounts, and true when the account was created by a provider (password sign-in refused).
  identities?: { provider: OAuthProvider; providerUserId: string }[];
  socialOnly?: boolean;
  // Optional so accounts written before migration 006 load unchanged: missing theme = system.
  theme?: ThemeChoice;
}

export const effectiveStatus = (u: { status?: UserStatus }): UserStatus => u.status ?? "approved";
export const GROUP_MAX = 40;
export const DEMO_EMAIL_DOMAIN = "demo.mental-math.local";
export const isDemoEmail = (email: string) => email.endsWith(`@${DEMO_EMAIL_DOMAIN}`);
export const DEMO_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const DEMO_MAX_ACCOUNTS = 200;

// paused and disabled both block sign-in and keep the data; only approved can be reached again by an admin (reactivate).
export type UserStatus = "pending" | "approved" | "rejected" | "paused" | "disabled";
export const USER_STATUSES: readonly UserStatus[] = ["pending", "approved", "rejected", "paused", "disabled"];
// Statuses an admin may set. pending is only ever the sign-up state, so it is not a target.
const ADMIN_TARGETS: readonly UserStatus[] = ["approved", "rejected", "paused", "disabled"];
// Admin moves that are allowed, from each current status. Setting the current status again is a no-op and always allowed.
const ALLOWED_MOVES: Record<UserStatus, readonly UserStatus[]> = {
  pending: ["approved", "rejected"],
  rejected: ["approved"],
  approved: ["rejected", "paused", "disabled"],
  paused: ["approved"],
  disabled: ["approved"],
};
export type PublicUser = Omit<User, "passwordHash" | "theme"> & { theme: ThemeChoice };
export type FieldErrors = Record<string, string>;

interface UsersFile { schemaVersion: 1; users: User[] }

// Carries the HTTP status and, for validation, per-field messages.
export class AccountError extends Error {
  constructor(message: string, public readonly status: 401 | 404 | 409 | 422, public readonly fields?: FieldErrors) {
    super(message);
    this.name = "AccountError";
  }
}

export const toPublic = ({ passwordHash: _hash, identities: _ids, socialOnly: _so, theme, ...rest }: User): PublicUser => ({ ...rest, theme: theme ?? DEFAULT_THEME });

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function parseProfile(input: unknown, fields: FieldErrors): Profile | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    fields.profile = "profile must be an object";
    return null;
  }
  const p = input as Record<string, unknown>;
  const before = Object.keys(fields).length;
  if (!(AGE_BANDS as readonly unknown[]).includes(p.ageBand)) fields["profile.ageBand"] = "choose an age band";
  if (!(STUDY_LEVELS as readonly unknown[]).includes(p.studyLevel)) fields["profile.studyLevel"] = "choose a study level";
  if (typeof p.goal !== "string" || p.goal.length > 200) fields["profile.goal"] = "goal must be text of at most 200 characters";
  if (!Number.isInteger(p.dailyMinutes) || (p.dailyMinutes as number) < 5 || (p.dailyMinutes as number) > 60) fields["profile.dailyMinutes"] = "daily minutes must be a whole number from 5 to 60";
  if (typeof p.timezone !== "string" || p.timezone.length > 64 || !isValidTimezone(p.timezone)) fields["profile.timezone"] = "choose a valid time zone";
  if (typeof p.reminders !== "boolean") fields["profile.reminders"] = "reminders must be on or off";
  if (Object.keys(fields).length > before) return null;
  return {
    ageBand: p.ageBand as Profile["ageBand"],
    studyLevel: p.studyLevel as Profile["studyLevel"],
    goal: p.goal as string,
    dailyMinutes: p.dailyMinutes as number,
    timezone: p.timezone as string,
    reminders: p.reminders as boolean,
  };
}

function parseName(v: unknown, fields: FieldErrors): string | null {
  const name = typeof v === "string" ? v.trim() : "";
  if (name.length < 1 || name.length > 80) {
    fields.name = "name must be 1 to 80 characters";
    return null;
  }
  return name;
}

function parseEmail(v: unknown, fields: FieldErrors): string | null {
  const email = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fields.email = "enter a valid email address";
    return null;
  }
  return email;
}

function parsePassword(v: unknown, fields: FieldErrors): string | null {
  if (typeof v !== "string" || v.length < PASSWORD_MIN || v.length > PASSWORD_MAX) {
    fields.password = `password must be ${PASSWORD_MIN} to ${PASSWORD_MAX} characters`;
    return null;
  }
  return v;
}

// Same limits as the user_identities CHECKs in migration 005.
const isStoredIdentity = (i: unknown): boolean => {
  const y = (typeof i === "object" && i !== null ? i : {}) as Record<string, unknown>;
  return (y.provider === "google" || y.provider === "github") && typeof y.providerUserId === "string" &&
    y.providerUserId.length >= 1 && y.providerUserId.length <= 255;
};

// Checks a stored user record on read. Anything malformed means the file is damaged.
export function validateStoredUser(u: unknown): u is User {
  if (typeof u !== "object" || u === null) return false;
  const x = u as Record<string, unknown>;
  const f: FieldErrors = {};
  return typeof x.id === "string" && typeof x.email === "string" && typeof x.name === "string" &&
    typeof x.passwordHash === "string" && (x.role === "admin" || x.role === "learner") &&
    typeof x.createdAt === "string" && !Number.isNaN(Date.parse(x.createdAt)) &&
    parseProfile(x.profile, f) !== null && Object.keys(f).length === 0 &&
    (x.status === undefined || USER_STATUSES.includes(x.status as UserStatus)) &&
    (x.group === undefined || x.group === null || typeof x.group === "string") &&
    (x.isDemo === undefined || typeof x.isDemo === "boolean") &&
    (x.lastSignInAt === undefined || x.lastSignInAt === null || typeof x.lastSignInAt === "string") &&
    (x.socialOnly === undefined || typeof x.socialOnly === "boolean") &&
    (x.identities === undefined || (Array.isArray(x.identities) && x.identities.every(isStoredIdentity))) &&
    (x.theme === undefined || isThemeChoice(x.theme));
}

export function loadUsers(): User[] {
  if (sqliteStore()) return repo.listUsers(getDb());
  const raw = readJson<UsersFile>(USERS_FILE);
  if (raw === null) return [];
  if (typeof raw !== "object" || raw === null || raw.schemaVersion !== 1 || !Array.isArray(raw.users) || !raw.users.every(validateStoredUser)) {
    throw new StateFileError(USERS_FILE);
  }
  return raw.users;
}

export function findUserByEmail(email: string): User | undefined {
  if (sqliteStore()) return repo.findUserByEmail(getDb(), email.trim().toLowerCase());
  return loadUsers().find((u) => u.email === email.trim().toLowerCase());
}

export function findUserById(id: string): User | undefined {
  if (sqliteStore()) return repo.findUserById(getDb(), id);
  return loadUsers().find((u) => u.id === id);
}

let queue: Promise<unknown> = Promise.resolve();
function serialize<T>(task: () => T | Promise<T>): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => undefined);
  return run;
}

// First sign-up only: copy (never move) the pre-accounts files into the admin's folder.
// Submissions that predate accounts get the admin's id so the upload check still passes for them.
function migrateLegacyFiles(adminId: string): void {
  const dest = userDataDir(adminId);
  fs.mkdirSync(dest, { recursive: true });
  const copies: [string, string][] = [[STATE_FILE, "user-state.json"], [SESSION_LOG_FILE, "session-logs.json"], [ATTEMPTS_FILE, "quiz-attempts.json"]];
  for (const [src, name] of copies) {
    const target = path.join(dest, name);
    if (fs.existsSync(src) && !fs.existsSync(target)) fs.copyFileSync(src, target);
  }
  const target = path.join(dest, "assignments.json");
  const legacy = fs.existsSync(ASSIGNMENTS_FILE) && !fs.existsSync(target) ? readJson<{ assignments?: { submissions?: Record<string, unknown>[] }[] }>(ASSIGNMENTS_FILE) : null;
  if (legacy) {
    for (const rec of legacy.assignments ?? []) for (const s of rec.submissions ?? []) s.userId ??= adminId;
    writeJsonAtomic(target, legacy);
  }
}

export interface SignUpInput { name: unknown; email: unknown; password: unknown; profile: unknown }

// Admins are set by configuration: ADMIN_EMAILS (comma-separated). With it empty, the first account becomes admin.
export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter((e) => e.length > 0);
}

// The role a new account gets. noAdminYet is true until an admin exists (the legacy data goes to that first admin).
export function roleFor(email: string, hasAnyUser: boolean): Role {
  const configured = adminEmails();
  if (configured.includes(email.trim().toLowerCase())) return "admin";
  return configured.length === 0 && !hasAnyUser ? "admin" : "learner";
}

// The first account created becomes the admin and takes over the pre-accounts data.
export function signUp(input: SignUpInput): Promise<PublicUser> {
  return serialize(async () => {
    const fields: FieldErrors = {};
    const name = parseName(input.name, fields);
    const email = parseEmail(input.email, fields);
    const password = parsePassword(input.password, fields);
    const profile = parseProfile(input.profile, fields);
    if (Object.keys(fields).length > 0 || name === null || email === null || password === null || profile === null) {
      throw new AccountError("Please fix the highlighted fields.", 422, fields);
    }
    if (sqliteStore()) return signUpSqlite({ name, email, password, profile });

    const users = loadUsers();
    if (users.some((u) => u.email === email)) throw new AccountError("Could not create account with these details", 409);

    const id = randomUUID();
    const role: Role = roleFor(email, users.length > 0);
    if (role === "admin" && !users.some((u) => u.role === "admin")) migrateLegacyFiles(id);
    // Only the first account (admin) is approved at sign-up; everyone else waits for an admin.
    const status: UserStatus = role === "admin" ? "approved" : "pending";
    const user: User = { id, email, name, passwordHash: await hashPassword(password), role, profile, createdAt: new Date().toISOString(), status, group: null, lastSignInAt: null };
    writeJsonAtomic(USERS_FILE, { schemaVersion: 1, users: [...users, user] });
    return toPublic(user);
  });
}

// SQLite: the check and the insert share one transaction. The hash is computed first (async work cannot run inside it).
async function signUpSqlite(d: { name: string; email: string; password: string; profile: Profile }): Promise<PublicUser> {
  const passwordHash = await hashPassword(d.password);
  const db = getDb();
  return db.transaction(() => {
    if (repo.findUserByEmail(db, d.email)) throw new AccountError("Could not create account with these details", 409);
    const role: Role = roleFor(d.email, repo.countUsers(db) > 0);
    const firstAdmin = role === "admin" && repo.countAdmins(db) === 0;
    // Configured or first admins are approved at sign-up; everyone else waits for an admin.
    const user: User = { id: randomUUID(), email: d.email, name: d.name, passwordHash, role, profile: d.profile, createdAt: new Date().toISOString(), status: role === "admin" ? "approved" : "pending", group: null, lastSignInAt: null };
    repo.insertUser(db, user);
    if (firstAdmin) inheritLegacyJson(db, user.id);
    return toPublic(user);
  }).immediate();
}

// The first admin takes over the pre-accounts JSON, as the JSON path does. The import is a savepoint inside the sign-up
// transaction: if it fails, its rows roll back, the account is still created, and the JSON files are not touched.
// Rerun later with MMA_CUTOVER_STEP=import (scripts/cutover.run.test.ts); same-content files are skipped.
function inheritLegacyJson(db: Db, adminId: string): void {
  try {
    importJson(db, { sourceDir: dataDir(), legacyOwnerId: adminId });
  } catch (err) {
    const detail = err instanceof ImportError ? JSON.stringify({ rejects: err.report.rejects, mismatches: err.report.mismatches }) : String(err);
    console.error(`Legacy JSON not copied for the first admin: ${detail}`);
  }
}

// Updates the signed-in user's own name, profile and/or theme. Role and email cannot be changed here.
export function updateUser(id: string, patch: { name?: unknown; profile?: unknown; theme?: unknown }): Promise<PublicUser> {
  return serialize(() => inTransaction(() => {
    const all = loadUsers();
    const user = all.find((u) => u.id === id);
    if (!user) throw new AccountError("Sign in required", 401);
    const fields: FieldErrors = {};
    const name = patch.name === undefined ? user.name : parseName(patch.name, fields);
    const profile = patch.profile === undefined
      ? user.profile
      : parseProfile(typeof patch.profile === "object" && patch.profile !== null ? { ...user.profile, ...patch.profile } : patch.profile, fields);
    if (patch.theme !== undefined && !isThemeChoice(patch.theme)) fields.theme = "theme must be light, dark or system";
    if (Object.keys(fields).length > 0 || name === null || profile === null) throw new AccountError("Please fix the highlighted fields.", 422, fields);
    const theme = isThemeChoice(patch.theme) ? patch.theme : (user.theme ?? DEFAULT_THEME);
    user.name = name;
    user.profile = profile;
    user.theme = theme;
    if (sqliteStore()) {
      repo.updateProfile(getDb(), id, name, profile);
      repo.setTheme(getDb(), id, theme);
    } else writeJsonAtomic(USERS_FILE, { schemaVersion: 1, users: all });
    return toPublic(user);
  }));
}

// Stamps the last successful sign-in. Runs on the same queue as every other write.
export function recordSignIn(id: string): Promise<PublicUser> {
  return serialize(() => {
    if (sqliteStore()) {
      // Primary-key lookup; the JSON path below still reads the whole file.
      const db = getDb();
      const user = repo.findUserById(db, id);
      if (!user) throw new AccountError("Sign in required", 401);
      user.lastSignInAt = new Date().toISOString();
      repo.setLastSignIn(db, id, user.lastSignInAt);
      return toPublic(user);
    }
    const all = loadUsers();
    const user = all.find((u) => u.id === id);
    if (!user) throw new AccountError("Sign in required", 401);
    user.lastSignInAt = new Date().toISOString();
    writeJsonAtomic(USERS_FILE, { schemaVersion: 1, users: all });
    return toPublic(user);
  });
}

// Accounts without password hashes, for the admin list. SQLite reads no password_hash column.
export function listPublicUsers(): PublicUser[] {
  if (sqliteStore()) return repo.listUserRows(getDb());
  return loadUsers().map(toPublic);
}

export interface AdminUserPatch { status?: unknown; group?: unknown; role?: unknown }

// Admin edits to another account. Guards: the status moves in ALLOWED_MOVES only, no self-demotion or self-rejection or
// self-pause or self-disable, the demo account stays approved and learner, and at least one approved admin must remain
// (paused and disabled are not approved, so they count as gone).
export function updateUserByAdmin(actorId: string, targetId: string, patch: AdminUserPatch): Promise<PublicUser> {
  // SQLite: the read for the admin-count rule and the write share one transaction.
  return serialize(() => inTransaction(() => {
    const all = loadUsers();
    const user = all.find((u) => u.id === targetId);
    if (!user) throw new AccountError("User not found", 404);
    const fields: FieldErrors = {};
    const isSelf = user.id === actorId;

    if (patch.status !== undefined) {
      const from = effectiveStatus(user);
      const to = patch.status;
      if (!ADMIN_TARGETS.includes(to as UserStatus)) fields.status = "status must be approved, rejected, paused or disabled";
      else if (user.isDemo) fields.status = "the demo account is always approved";
      else if (to !== from && !ALLOWED_MOVES[from].includes(to as UserStatus)) fields.status = `an account cannot move from ${from} to ${to}`;
      else if (isSelf && (to === "rejected" || to === "paused" || to === "disabled")) fields.status = "you cannot reject, pause or disable your own account";
    }
    if (patch.role !== undefined) {
      if (patch.role !== "admin" && patch.role !== "learner") fields.role = "role must be admin or learner";
      else if (user.isDemo && patch.role !== "learner") fields.role = "the demo account stays a learner";
      else if (isSelf && patch.role === "learner") fields.role = "you cannot demote your own account";
    }
    let group = user.group ?? null;
    if (patch.group !== undefined) {
      if (patch.group === null) group = null;
      else if (typeof patch.group === "string" && patch.group.trim().length <= GROUP_MAX) group = patch.group.trim() || null;
      else fields.group = `group must be text of at most ${GROUP_MAX} characters, or null`;
    }
    if (Object.keys(fields).length > 0) throw new AccountError("Please fix the highlighted fields.", 422, fields);

    const next = { ...user, status: (patch.status as UserStatus | undefined) ?? effectiveStatus(user), role: (patch.role as Role | undefined) ?? user.role, group };
    const after = all.map((u) => (u.id === user.id ? next : u));
    if (!after.some((u) => u.role === "admin" && effectiveStatus(u) === "approved")) {
      throw new AccountError("At least one approved admin must remain.", 422, { status: "keep an approved admin" });
    }
    Object.assign(user, next);
    if (sqliteStore()) repo.updateAccess(getDb(), next);
    else writeJsonAtomic(USERS_FILE, { schemaVersion: 1, users: all });
    return toPublic(user);
  }));
}

// Demo accounts to remove before adding one: older than 24 hours, then the oldest until there is room under DEMO_MAX_ACCOUNTS.
// Input must be sorted by createdAt, oldest first.
function demoRemovals(demos: { id: string; createdAt: string }[], now: Date): string[] {
  const expired = demos.filter((u) => now.getTime() - Date.parse(u.createdAt) > DEMO_MAX_AGE_MS);
  const live = demos.filter((u) => !expired.includes(u));
  return [...expired, ...live.slice(0, Math.max(0, live.length - DEMO_MAX_ACCOUNTS + 1))].map((u) => u.id);
}

// One new demo account per visitor. In the same queue step, demo accounts are pruned (see demoRemovals). Returns the removed ids so the caller can clear their sessions and data.
// saveLead runs inside the same SQLite transaction as the user insert, so the name and the lead row land together or not at all.
export function createDemoUser(now: Date, name = "Demo learner", saveLead?: (demoUserId: string) => void): Promise<{ user: PublicUser; removed: string[] }> {
  return serialize(async () => {
    const profile: Profile = { ageBand: "25-44", studyLevel: "self-taught", goal: "Try the demo", dailyMinutes: 15, timezone: "UTC", reminders: false };
    const user: User = {
      id: randomUUID(),
      email: `demo-${randomBytes(8).toString("hex")}@${DEMO_EMAIL_DOMAIN}`,
      name,
      // Random and never shown; password sign-in to a demo email is refused before any hash check.
      passwordHash: await hashPassword(randomBytes(32).toString("base64url")),
      role: "learner",
      profile,
      createdAt: now.toISOString(),
      status: "approved",
      group: "demo",
      isDemo: true,
      lastSignInAt: null,
    };
    if (sqliteStore()) {
      // Listing and pruning share one transaction, so the count cannot change between them.
      return inTransaction(() => {
        const db = getDb();
        const removed = demoRemovals(repo.listDemoUsers(db), now);
        repo.deleteDemoUsers(db, removed);
        repo.insertUser(db, user);
        saveLead?.(user.id);
        return { user: toPublic(user), removed };
      });
    }
    const all = loadUsers();
    const demos = all.filter((u) => u.isDemo).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const removed = demoRemovals(demos, now);
    writeJsonAtomic(USERS_FILE, { schemaVersion: 1, users: [...all.filter((u) => !removed.includes(u.id)), user] });
    return { user: toPublic(user), removed };
  });
}

// A demo account is expired once it is older than DEMO_MAX_AGE_MS. Checked on every demo request, not only at sign-up.
export const demoExpired = (u: { isDemo?: boolean; createdAt: string }, now = Date.now()): boolean =>
  u.isDemo === true && now - Date.parse(u.createdAt) > DEMO_MAX_AGE_MS;

// Removes demo accounts by id (SQLite rows cascade; JSON rewrites the users file). Non-demo ids are never removed.
export function removeDemoUsers(ids: string[]): Promise<void> {
  return serialize(() => {
    if (ids.length === 0) return;
    if (sqliteStore()) {
      repo.deleteDemoUsers(getDb(), ids);
      return;
    }
    const all = loadUsers();
    writeJsonAtomic(USERS_FILE, { schemaVersion: 1, users: all.filter((u) => !(u.isDemo && ids.includes(u.id))) });
  });
}

// Social sign-in. Profile defaults for accounts created by a provider; the learner can change them in settings.
const SOCIAL_PROFILE: Profile = { ageBand: "25-44", studyLevel: "self-taught", goal: "", dailyMinutes: 15, timezone: "UTC", reminders: false };

export interface SocialIdentity { provider: OAuthProvider; providerUserId: string; email: string; name: string }

// Finds the account by provider identity, then by email (the caller has already checked the provider's email is verified).
// Creates a pending account unless it is the first one ever (admin, approved). Returns "blocked" for the demo domain.
export function signInWithIdentity(id: SocialIdentity): Promise<{ user: PublicUser } | { blocked: true; reason?: "email_in_use" }> {
  return serialize(async () => {
    if (isDemoEmail(id.email)) return { blocked: true as const };
    const link = { provider: id.provider, providerUserId: id.providerUserId };
    const hasLink = (u: User) => u.identities?.some((i) => i.provider === id.provider && i.providerUserId === id.providerUserId) ?? false;
    if (sqliteStore()) return signInWithIdentitySqlite(id, link);

    const all = loadUsers();
    const existing = all.find(hasLink);
    if (existing) return { user: toPublic(existing) };
    // Never link by email: sign-up does not verify email, so a matching address may belong to someone else.
    if (all.some((u) => u.email === id.email)) return { blocked: true as const, reason: "email_in_use" as const };
    const userId = randomUUID();
    const role: Role = roleFor(id.email, all.length > 0);
    if (role === "admin" && !all.some((u) => u.role === "admin")) migrateLegacyFiles(userId);
    const user: User = {
      id: userId, email: id.email, name: id.name,
      // Random and never disclosed: the account has no password, and socialOnly refuses password sign-in before any check.
      passwordHash: await hashPassword(randomBytes(64).toString("base64url")),
      role, profile: SOCIAL_PROFILE, createdAt: new Date().toISOString(),
      status: role === "admin" ? "approved" : "pending", group: null, lastSignInAt: null,
      identities: [link], socialOnly: true,
    };
    writeJsonAtomic(USERS_FILE, { schemaVersion: 1, users: [...all, user] });
    return { user: toPublic(user) };
  });
}

async function signInWithIdentitySqlite(id: SocialIdentity, link: { provider: OAuthProvider; providerUserId: string }): Promise<{ user: PublicUser } | { blocked: true; reason: "email_in_use" }> {
  const passwordHash = await hashPassword(randomBytes(64).toString("base64url"));
  const db = getDb();
  return db.transaction(() => {
    const existing = repo.findUserByIdentity(db, id.provider, id.providerUserId);
    if (existing) return { user: toPublic(existing) };
    // Never link by email (see signInWithIdentity): a matching address may belong to someone else.
    if (repo.findUserByEmail(db, id.email)) return { blocked: true as const, reason: "email_in_use" as const };
    const role: Role = roleFor(id.email, repo.countUsers(db) > 0);
    const firstAdmin = role === "admin" && repo.countAdmins(db) === 0;
    const user: User = {
      id: randomUUID(), email: id.email, name: id.name, passwordHash, role, profile: SOCIAL_PROFILE, createdAt: new Date().toISOString(),
      status: role === "admin" ? "approved" : "pending", group: null, lastSignInAt: null, identities: [link], socialOnly: true,
    };
    repo.insertUser(db, user);
    repo.insertIdentity(db, link.provider, link.providerUserId, user.id);
    if (firstAdmin) inheritLegacyJson(db, user.id);
    return { user: toPublic(user) };
  }).immediate();
}
