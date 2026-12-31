// Accounts. Only this module and its siblings in repositories/ run SQL. Column lists are explicit; password_hash is read here only.
import type { Db } from "../connection";
import type { Profile, PublicUser, Role, User, UserStatus } from "../../auth/userStore";
import { DEFAULT_THEME, type ThemeChoice } from "../../theme";
import type { OAuthProvider } from "../../auth/oauthConfig";

interface PublicRow {
  id: string; email: string; name: string; role: Role; status: UserStatus;
  group_name: string | null; is_demo: number; age_band: Profile["ageBand"]; study_level: Profile["studyLevel"];
  goal: string; daily_minutes: number; timezone: string; reminders: number; created_at: string; last_sign_in_at: string | null; theme: ThemeChoice;
}
interface Row extends PublicRow { password_hash: string; social_only: number }

const PUBLIC_COLS = "id, email, name, role, status, group_name, is_demo, age_band, study_level, goal, daily_minutes, timezone, reminders, created_at, last_sign_in_at, theme";
const COLS = `${PUBLIC_COLS}, password_hash, social_only`;

const toPublicUser = (r: PublicRow): PublicUser => ({
  id: r.id, email: r.email, name: r.name, role: r.role, status: r.status,
  group: r.group_name, isDemo: r.is_demo === 1, lastSignInAt: r.last_sign_in_at, createdAt: r.created_at, theme: r.theme,
  profile: {
    ageBand: r.age_band, studyLevel: r.study_level, goal: r.goal, dailyMinutes: r.daily_minutes,
    timezone: r.timezone, reminders: r.reminders === 1,
  },
});

// socialOnly is present only when true, so ordinary accounts keep the same shape as before.
const toUser = (r: Row): User => ({ ...toPublicUser(r), passwordHash: r.password_hash, ...(r.social_only === 1 ? { socialOnly: true } : {}) });

export function listUsers(db: Db): User[] {
  return (db.prepare(`SELECT ${COLS} FROM users ORDER BY rowid`).all() as Row[]).map(toUser);
}

// Admin list: no password_hash column is read at all.
export function listUserRows(db: Db): PublicUser[] {
  return (db.prepare(`SELECT ${PUBLIC_COLS} FROM users ORDER BY rowid`).all() as PublicRow[]).map(toPublicUser);
}

export function findUserByEmail(db: Db, email: string): User | undefined {
  const r = db.prepare(`SELECT ${COLS} FROM users WHERE email = ?`).get(email) as Row | undefined;
  return r && toUser(r);
}

export function findUserById(db: Db, id: string): User | undefined {
  const r = db.prepare(`SELECT ${COLS} FROM users WHERE id = ?`).get(id) as Row | undefined;
  return r && toUser(r);
}

// Subquery, not a join: the column names "id" would be ambiguous with user_identities joined in.
export function findUserByIdentity(db: Db, provider: OAuthProvider, providerUserId: string): User | undefined {
  const r = db.prepare(`SELECT ${COLS} FROM users WHERE id = (SELECT user_id FROM user_identities WHERE provider = ? AND provider_user_id = ?)`)
    .get(provider, providerUserId) as Row | undefined;
  return r && toUser(r);
}

// Re-linking the same identity to the same user is a no-op.
export function insertIdentity(db: Db, provider: OAuthProvider, providerUserId: string, userId: string): void {
  db.prepare("INSERT OR IGNORE INTO user_identities (provider, provider_user_id, user_id) VALUES (?, ?, ?)").run(provider, providerUserId, userId);
}

// Plain INSERT for the importer: a CHECK violation or an identity owned by another user throws, so it becomes a reject.
export function insertIdentityStrict(db: Db, provider: OAuthProvider, providerUserId: string, userId: string): void {
  db.prepare("INSERT INTO user_identities (provider, provider_user_id, user_id) VALUES (?, ?, ?)").run(provider, providerUserId, userId);
}

export function countAdmins(db: Db): number {
  return (db.prepare("SELECT count(*) AS n FROM users WHERE role = ?").get("admin") as { n: number }).n;
}

export function countUsers(db: Db): number {
  return (db.prepare("SELECT count(*) AS n FROM users").get() as { n: number }).n;
}

export function insertUser(db: Db, u: User): void {
  db.transaction(() => {
    if (u.group) db.prepare("INSERT OR IGNORE INTO groups (name) VALUES (?)").run(u.group);
    db.prepare(`INSERT INTO users (${COLS}) VALUES (@id, @email, @name, @role, @status, @group_name, @is_demo, @age_band, @study_level, @goal, @daily_minutes, @timezone, @reminders, @created_at, @last_sign_in_at, @theme, @password_hash, @social_only)`).run({
      id: u.id, email: u.email, name: u.name, password_hash: u.passwordHash, role: u.role, status: u.status ?? "approved",
      group_name: u.group ?? null, is_demo: u.isDemo ? 1 : 0, age_band: u.profile.ageBand, study_level: u.profile.studyLevel,
      goal: u.profile.goal, daily_minutes: u.profile.dailyMinutes, timezone: u.profile.timezone, reminders: u.profile.reminders ? 1 : 0,
      created_at: u.createdAt, last_sign_in_at: u.lastSignInAt ?? null, theme: u.theme ?? DEFAULT_THEME, social_only: u.socialOnly ? 1 : 0,
    });
  })();
}

export function updateProfile(db: Db, id: string, name: string, p: Profile): void {
  db.prepare("UPDATE users SET name = @name, age_band = @age_band, study_level = @study_level, goal = @goal, daily_minutes = @daily_minutes, timezone = @timezone, reminders = @reminders WHERE id = @id").run({
    id, name, age_band: p.ageBand, study_level: p.studyLevel, goal: p.goal, daily_minutes: p.dailyMinutes, timezone: p.timezone, reminders: p.reminders ? 1 : 0,
  });
}

// Role, status, group and demo flag are written together so the admin rules see one consistent row.
export function updateAccess(db: Db, u: Pick<User, "id" | "role" | "status" | "group" | "isDemo">): void {
  db.transaction(() => {
    if (u.group) db.prepare("INSERT OR IGNORE INTO groups (name) VALUES (?)").run(u.group);
    db.prepare("UPDATE users SET role = @role, status = @status, group_name = @group_name, is_demo = @is_demo WHERE id = @id").run({
      id: u.id, role: u.role, status: u.status ?? "approved", group_name: u.group ?? null, is_demo: u.isDemo ? 1 : 0,
    });
  })();
}

// Demo accounts oldest first. Uses the partial index users_demo_created (migration 006); the test checks the plan.
export const DEMO_LIST_SQL = "SELECT id, created_at AS createdAt FROM users WHERE is_demo = 1 ORDER BY created_at";
export function listDemoUsers(db: Db): { id: string; createdAt: string }[] {
  return db.prepare(DEMO_LIST_SQL).all() as { id: string; createdAt: string }[];
}

export function setTheme(db: Db, id: string, theme: ThemeChoice): void {
  db.prepare("UPDATE users SET theme = @theme WHERE id = @id").run({ id, theme });
}

export function setLastSignIn(db: Db, id: string, at: string): void {
  db.prepare("UPDATE users SET last_sign_in_at = ? WHERE id = ?").run(at, id);
}

// Removes demo accounts only (the is_demo guard). Their sessions, learner rows and assignments cascade with them.
export function deleteDemoUsers(db: Db, ids: string[]): void {
  const stmt = db.prepare("DELETE FROM users WHERE id = ? AND is_demo = 1");
  for (const id of ids) stmt.run(id);
}
