// One-off cut-over: copies the JSON data under sourceDir into the SQLite database.
// Reads only. It never writes, moves or deletes a file under sourceDir (snapshotJson copies them to a backup folder).
// Idempotent: a file whose content hash is already in import_runs is skipped, and a row whose id already exists is skipped.
// Phase 1 validates everything and collects rejects. Phase 2 writes in one transaction and reconciles the counts;
// any reject or mismatch throws ImportError, which rolls the whole transaction back.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { LearnerState } from "../../core/types";
import { readJson } from "../atomicJson";
import { effectiveStatus, validateStoredUser, type User } from "../auth/userStore";
import { validateRules, type RulesConfig } from "../rules";
import { validatePath, type PathConfig } from "../path";
import { validateAssignmentStore } from "../assignmentStore";
import { migrateState } from "../migrate";
import { validateLearnerState } from "../validateState";
import { SKILL_ORDER, type SkillId } from "../skills";
import type { AttemptSummary } from "../reportScoring";
import type { Assignment, AssignmentRecord, Submission } from "../assignmentTypes";
import type { Message as JsonMessage } from "../messageStore";
import type { Db } from "./connection";
import { ERROR_TAGS } from "./refData";
import { insertIdentityStrict, insertUser, findUserById, findUserByIdentity, updateAccess } from "./repositories/users";
import { ensureGroup } from "./repositories/groups";
import { insertSession } from "./repositories/sessions";
import { saveRules, savePath } from "./repositories/rulesPath";
import { insertAttempt } from "./repositories/attempts";
import { insertSessionLog } from "./repositories/sessionLogs";
import { saveLearnerState } from "./repositories/learnerState";
import { insertAssignment, insertSubmission } from "./repositories/assignments";
import { insertMessage, importRead } from "./repositories/messages";
import { hasImportRun, recordImportRun } from "./repositories/importRuns";
import { rowExists, tableCounts, attemptSumsByUser, integrityProblems } from "./repositories/counts";
import { uploadFileNames } from "./repositories/assignments";

const TOP_FILES = ["users.json", "sessions.json", "rules.json", "path.json", "messages.json"] as const;
const OWNER_FILES = ["user-state.json", "quiz-attempts.json", "session-logs.json", "assignments.json"] as const;
const UPLOAD_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|pdf)$/;
const ISO = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export interface ImportReport {
  imported: string[];        // source files written in this run
  skipped: string[];         // source files already imported (same hash) or not applicable, with the reason
  rejects: { file: string; id: string; reason: string }[];
  mismatches: string[];      // reconciliation failures
  counts: Record<string, number>; // database row counts after the import
}

export class ImportError extends Error {
  constructor(public readonly report: ImportReport) {
    super(`JSON import aborted: ${report.rejects.length} rejects, ${report.mismatches.length} mismatches`);
    this.name = "ImportError";
  }
}

// legacyOwnerId: first sign-up mode. Reads only the four top-level per-learner files and gives them to that account.
// No users.json is needed, and the global tables (users, sessions, groups, messages) are not reconciled.
export interface ImportOptions { sourceDir: string; now?: Date; legacyOwnerId?: string }

const GLOBAL_TABLES = ["users", "user_identities", "groups", "sessions", "messages", "message_reads"] as const;

interface Source { rel: string; owner: string | null; name: string; sha: string; data: unknown }

const sha256 = (b: Buffer | string) => crypto.createHash("sha256").update(b).digest("hex");

// Copy (never move) the JSON files and the users folder into backupRoot/json-<stamp>/. Returns the new folder.
export function snapshotJson(sourceDir: string, backupRoot: string, now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const dest = path.join(backupRoot, `json-${stamp}`);
  fs.mkdirSync(dest, { recursive: true });
  for (const f of fs.readdirSync(sourceDir)) {
    if (f.endsWith(".json")) fs.copyFileSync(path.join(sourceDir, f), path.join(dest, f));
  }
  const usersDir = path.join(sourceDir, "users");
  if (fs.existsSync(usersDir)) fs.cpSync(usersDir, path.join(dest, "users"), { recursive: true });
  return dest;
}

function readSources(dir: string, report: ImportReport, legacyOnly: boolean): Source[] {
  const out: Source[] = [];
  const read = (abs: string, rel: string, owner: string | null, name: string) => {
    if (!fs.existsSync(abs)) return;
    const buf = fs.readFileSync(abs);
    try {
      out.push({ rel, owner, name, sha: sha256(buf), data: JSON.parse(buf.toString("utf8")) });
    } catch {
      report.rejects.push({ file: rel, id: "*", reason: "not valid JSON" });
    }
  };
  // OWNER_FILES at top level are pre-accounts copies
  for (const n of legacyOnly ? OWNER_FILES : [...TOP_FILES, ...OWNER_FILES]) read(path.join(dir, n), n, null, n);
  if (legacyOnly) return out;
  const usersDir = path.join(dir, "users");
  if (fs.existsSync(usersDir)) {
    for (const d of fs.readdirSync(usersDir, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      for (const n of OWNER_FILES) read(path.join(usersDir, d.name, n), `users/${d.name}/${n}`, d.name, n);
    }
  }
  return out;
}

// Phase 1 helpers: each returns rows, pushing rejects for anything it cannot store.
function parseUsers(src: Source, report: ImportReport): User[] {
  const data = src.data as { schemaVersion?: unknown; users?: unknown };
  if (!isObj(src.data) || data.schemaVersion !== 1 || !Array.isArray(data.users)) {
    report.rejects.push({ file: src.rel, id: "*", reason: "expected { schemaVersion: 1, users: [] }" });
    return [];
  }
  const out: User[] = [];
  data.users.forEach((u, i) => {
    if (!validateStoredUser(u)) {
      report.rejects.push({ file: src.rel, id: `#${i}`, reason: "invalid user record" });
      return;
    }
    // Legacy rules: missing status = approved, missing isDemo = 0, missing group = none.
    out.push({ ...u, status: effectiveStatus(u), isDemo: u.isDemo ?? false, group: u.group ?? null, lastSignInAt: u.lastSignInAt ?? null });
  });
  return out;
}

function parseAttempts(src: Source, report: ImportReport): AttemptSummary[] {
  const list = (src.data as { attempts?: unknown }).attempts;
  if (!Array.isArray(list)) { report.rejects.push({ file: src.rel, id: "*", reason: "attempts must be a list" }); return []; }
  const out: AttemptSummary[] = [];
  for (const a of list) {
    const x = a as Record<string, unknown>;
    const ok = isObj(a) && typeof x.id === "string" && ISO(x.at) && Number.isInteger(x.items) && (x.items as number) >= 1 &&
      typeof x.accuracy === "number" && x.accuracy >= 0 && x.accuracy <= 1 && typeof x.medianSec === "number" && x.medianSec >= 0 &&
      Array.isArray(x.errorTags) && Array.isArray(x.resolvedErrorTags) && Array.isArray(x.results);
    if (!ok) { report.rejects.push({ file: src.rel, id: String(isObj(a) ? x.id : "?"), reason: "invalid attempt" }); continue; }
    out.push({ ...(a as unknown as AttemptSummary), deltaAccuracy: (x.deltaAccuracy as number | null) ?? null, deltaMedianSec: (x.deltaMedianSec as number | null) ?? null });
  }
  return out;
}

interface LogRow { key: string; entry: { skill: SkillId; correct: boolean; errorTag: string | null; latencyMs: number | null; hintsUsed: number | null; at: string } }

// Duplicate entries in one file collapse to one row (same key), so the count below is over unique entries.
function parseLogs(src: Source, owner: string, report: ImportReport): LogRow[] {
  const list = (src.data as { sessions?: unknown }).sessions;
  if (!Array.isArray(list)) { report.rejects.push({ file: src.rel, id: "*", reason: "sessions must be a list" }); return []; }
  const seen = new Set<string>();
  const out: LogRow[] = [];
  list.forEach((e, i) => {
    const x = (isObj(e) ? e : {}) as Record<string, unknown>;
    const ok = SKILL_ORDER.includes(x.skill as SkillId) && typeof x.correct === "boolean" && ISO(x.at) &&
      (x.errorTag == null || (typeof x.errorTag === "string" && ERROR_TAGS.includes(x.errorTag as never))) &&
      (x.latencyMs == null || isCount(x.latencyMs)) && (x.hintsUsed == null || isCount(x.hintsUsed));
    if (!ok) { report.rejects.push({ file: src.rel, id: `#${i}`, reason: "invalid drill entry" }); return; }
    const entry = { skill: x.skill as SkillId, correct: x.correct as boolean, errorTag: (x.errorTag as string | null) ?? null,
      latencyMs: (x.latencyMs as number | null) ?? null, hintsUsed: (x.hintsUsed as number | null) ?? null, at: x.at as string };
    const key = sha256(JSON.stringify([owner, entry.at, entry.skill, entry.correct, entry.errorTag, entry.latencyMs, entry.hintsUsed]));
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ key, entry });
  });
  return out;
}

function parseAssignments(src: Source, owner: string, report: ImportReport): AssignmentRecord[] {
  try {
    return validateAssignmentStore(src.data).assignments;
  } catch {
    report.rejects.push({ file: src.rel, id: owner, reason: "invalid assignments file" });
    return [];
  }
}

function parseMessages(src: Source, userIds: Set<string>, report: ImportReport): (Omit<JsonMessage, "readBy"> & { readBy: string[] })[] {
  const list = (src.data as { messages?: unknown }).messages;
  if (!Array.isArray(list)) { report.rejects.push({ file: src.rel, id: "*", reason: "messages must be a list" }); return []; }
  const out: (Omit<JsonMessage, "readBy"> & { readBy: string[] })[] = [];
  for (const m of list) {
    const x = (isObj(m) ? m : {}) as Record<string, unknown>;
    const readBy = Array.isArray(x.readBy) ? x.readBy : null;
    const ok = typeof x.id === "string" && ISO(x.createdAt) && typeof x.title === "string" && x.title.length >= 1 && x.title.length <= 120 &&
      typeof x.body === "string" && x.body.length >= 1 && x.body.length <= 2000 && typeof x.from === "string" && userIds.has(x.from) &&
      readBy !== null && readBy.every((r) => typeof r === "string" && userIds.has(r)) &&
      ((x.audience === "all") || (x.audience === "group" && typeof x.group === "string" && x.group.length >= 1) ||
        (x.audience === "user" && typeof x.userId === "string" && userIds.has(x.userId)));
    if (!ok) { report.rejects.push({ file: src.rel, id: String(x.id ?? "?"), reason: "invalid message, unknown user, or unknown group" }); continue; }
    out.push({ ...(x as unknown as JsonMessage), readBy: readBy as string[] });
  }
  return out;
}

// Phase 2 writers. Each runs inside the caller's transaction and returns the number of rows it added or found.
// Strict insert: a CHECK violation or an identity owned by another user throws and becomes a reject.
// An identity already linked to this same user is skipped, so a re-import writes it once.
function writeIdentities(db: Db, u: User, report: ImportReport): void {
  for (const i of u.identities ?? []) {
    try {
      if (findUserByIdentity(db, i.provider, i.providerUserId)?.id === u.id) continue;
      insertIdentityStrict(db, i.provider, i.providerUserId, u.id);
    } catch (err) { report.rejects.push({ file: "users.json", id: u.id, reason: (err as Error).message }); }
  }
}

function writeUsers(db: Db, users: User[], report: ImportReport): void {
  for (const u of users) {
    try {
      if (findUserById(db, u.id)) updateAccess(db, u);
      else insertUser(db, u);
      writeIdentities(db, u, report);
    } catch (err) { report.rejects.push({ file: "users.json", id: u.id, reason: (err as Error).message }); }
  }
}

export function importJson(db: Db, opts: ImportOptions): ImportReport {
  const now = opts.now ?? new Date();
  const nowIso = now.toISOString();
  const report: ImportReport = { imported: [], skipped: [], rejects: [], mismatches: [], counts: {} };
  const legacy = opts.legacyOwnerId !== undefined;
  const sources = readSources(opts.sourceDir, report, legacy);
  const find = (rel: string) => sources.find((s) => s.rel === rel);

  // Phase 1: parse and validate every source, without touching the database.
  const usersSrc = find("users.json");
  const users = usersSrc ? parseUsers(usersSrc, report) : [];
  const userIds = new Set(users.map((u) => u.id));
  const admin = legacy ? { id: opts.legacyOwnerId as string } : users.find((u) => u.role === "admin");

  // Legacy top-level files belong to the first admin, and only when the admin folder has no copy of that file.
  const owned: { src: Source; owner: string }[] = [];
  for (const s of sources) {
    if (s.owner !== null) {
      if (!userIds.has(s.owner)) report.rejects.push({ file: s.rel, id: s.owner, reason: "folder has no account in users.json" });
      else owned.push({ src: s, owner: s.owner });
    }
  }
  for (const n of OWNER_FILES) {
    const top = find(n);
    if (!top) continue;
    if (!admin) { report.skipped.push(`${n} (no admin account yet; sign up the first admin, then rerun)`); continue; }
    if (sources.some((s) => s.owner === admin.id && s.name === n)) { report.skipped.push(`${n} (admin folder has its own copy)`); continue; }
    owned.push({ src: top, owner: admin.id });
  }

  const sessionsSrc = find("sessions.json");
  const sessionRows: { hash: string; userId: string; createdAt: string; expiresAt: string; src: Source }[] = [];
  if (sessionsSrc) {
    const map = (sessionsSrc.data as { sessions?: unknown }).sessions;
    if (!isObj(sessionsSrc.data) || sessionsSrc.data.schemaVersion !== 1 || !isObj(map)) {
      report.rejects.push({ file: sessionsSrc.rel, id: "*", reason: "expected { schemaVersion: 1, sessions: {} }" });
    } else {
      for (const [hash, rec] of Object.entries(map)) {
        const r = (isObj(rec) ? rec : {}) as Record<string, unknown>;
        if (!/^[0-9a-f]{64}$/.test(hash) || typeof r.userId !== "string" || !userIds.has(r.userId) || !ISO(r.createdAt) || !ISO(r.expiresAt)) {
          report.rejects.push({ file: sessionsSrc.rel, id: hash.slice(0, 12), reason: "invalid session or unknown user" });
          continue;
        }
        if (Date.parse(r.expiresAt) <= now.getTime()) { report.skipped.push(`session ${hash.slice(0, 12)} (expired)`); continue; }
        sessionRows.push({ hash, userId: r.userId, createdAt: r.createdAt, expiresAt: r.expiresAt, src: sessionsSrc });
      }
    }
  }

  const rulesSrc = find("rules.json");
  let rules: RulesConfig | null = null;
  if (rulesSrc) {
    try { rules = validateRules(rulesSrc.data); } catch { report.rejects.push({ file: rulesSrc.rel, id: "*", reason: "invalid rules" }); }
  }
  const pathSrc = find("path.json");
  let learningPath: PathConfig | null = null;
  if (pathSrc) {
    const res = validatePath(pathSrc.data);
    if (res.ok) learningPath = res.value;
    else report.rejects.push({ file: pathSrc.rel, id: "*", reason: "invalid path" });
  }

  const messagesSrc = find("messages.json");
  const messages = messagesSrc ? parseMessages(messagesSrc, userIds, report) : [];

  // Per-owner rows (all owners, including ones whose file is skipped below, so the expected counts are complete).
  const states: { src: Source; owner: string; state: LearnerState }[] = [];
  const attempts: { src: Source; owner: string; rows: AttemptSummary[] }[] = [];
  const logs: { src: Source; owner: string; rows: LogRow[] }[] = [];
  const assignments: { src: Source; owner: string; rows: AssignmentRecord[] }[] = [];
  for (const { src, owner } of owned) {
    if (src.name === "user-state.json") {
      const state = migrateState(src.data);
      const problem = state ? validateLearnerState(state) : "unknown state schema";
      if (!state || problem) report.rejects.push({ file: src.rel, id: owner, reason: problem ?? "invalid state" });
      else states.push({ src, owner, state });
    } else if (src.name === "quiz-attempts.json") attempts.push({ src, owner, rows: parseAttempts(src, report) });
    else if (src.name === "session-logs.json") logs.push({ src, owner, rows: parseLogs(src, owner, report) });
    else if (src.name === "assignments.json") assignments.push({ src, owner, rows: parseAssignments(src, owner, report) });
  }

  // Expected counts follow the caps the database applies (200 attempts, 500 logs, 50 assignments, 20 submissions, 200 messages).
  const groups = new Set<string>();
  for (const u of users) if (u.group) groups.add(u.group);
  for (const m of messages) if (m.group) groups.add(m.group);
  const expected: Record<string, number> = {
    users: users.length,
    user_identities: users.reduce((n, u) => n + (u.identities?.length ?? 0), 0),
    groups: groups.size,
    sessions: sessionRows.length,
    learner_state: states.length,
    attempts: attempts.reduce((n, a) => n + Math.min(a.rows.length, 200), 0),
    session_logs: logs.reduce((n, l) => n + Math.min(l.rows.length, 500), 0),
    assignments: assignments.reduce((n, a) => n + Math.min(a.rows.length, 50), 0),
    submissions: assignments.reduce((n, a) => n + a.rows.reduce((k, r) => k + Math.min(r.submissions.length, 20), 0), 0),
    messages: Math.min(messages.length, 200),
    message_reads: messages.reduce((n, m) => n + m.readBy.length, 0),
  };
  if (legacy) for (const t of GLOBAL_TABLES) delete expected[t];
  const expectedUploads = new Set<string>();
  for (const a of assignments) for (const r of a.rows) for (const s of r.submissions) if (s.upload) expectedUploads.add(s.upload.file);
  const expectedSums: Record<string, number> = {};
  for (const s of states) expectedSums[s.owner] = s.state.skills ? Object.values(s.state.skills).reduce((n, p) => n + (p?.attempts ?? 0), 0) : 0;

  if (report.rejects.length > 0) throw new ImportError(report);

  // Phase 2: one transaction. A reject or a mismatch throws, which rolls back every write.
  const importedFile = (src: Source, fn: () => void) => {
    if (hasImportRun(db, src.rel, src.sha)) { report.skipped.push(`${src.rel} (already imported, same content)`); return; }
    fn();
    recordImportRun(db, src.rel, src.sha, nowIso, {});
    report.imported.push(src.rel);
  };
  const guard = (src: Source, id: string, fn: () => void) => {
    try { fn(); } catch (err) { report.rejects.push({ file: src.rel, id, reason: (err as Error).message }); }
  };

  db.transaction(() => {
    if (usersSrc) importedFile(usersSrc, () => writeUsers(db, users, report));
    if (sessionsSrc) importedFile(sessionsSrc, () => sessionRows.forEach((r) => {
      if (!rowExists(db, "sessions", r.hash)) guard(r.src, r.hash.slice(0, 12), () => insertSession(db, r.hash, r.userId, r.createdAt, r.expiresAt));
    }));
    if (rulesSrc && rules) importedFile(rulesSrc, () => saveRules(db, rules as RulesConfig, admin?.id ?? null, nowIso));
    if (pathSrc && learningPath) importedFile(pathSrc, () => savePath(db, learningPath as PathConfig));
    if (messagesSrc) importedFile(messagesSrc, () => {
      for (const m of messages) {
        if (rowExists(db, "messages", m.id)) continue;
        guard(messagesSrc, m.id, () => {
          if (m.group) ensureGroup(db, m.group);
          insertMessage(db, { id: m.id, createdAt: m.createdAt, title: m.title, body: m.body, audience: m.audience,
            group: m.group, userId: m.userId, from: m.from });
          for (const r of m.readBy) importRead(db, m.id, r, nowIso);
        });
      }
    });
    for (const s of states) importedFile(s.src, () => guard(s.src, s.owner, () => saveLearnerState(db, s.owner, s.state)));
    for (const a of attempts) importedFile(a.src, () => {
      for (const r of a.rows.slice(-200)) {
        if (!rowExists(db, "attempts", r.id)) guard(a.src, r.id, () => insertAttempt(db, a.owner, r));
      }
    });
    for (const l of logs) importedFile(l.src, () => {
      for (const r of l.rows) guard(l.src, r.key.slice(0, 12), () => insertSessionLog(db, l.owner, r.entry, r.key));
    });
    for (const a of assignments) importedFile(a.src, () => {
      for (const r of a.rows) {
        if (!rowExists(db, "assignments", r.assignment.id)) guard(a.src, r.assignment.id, () => insertAssignment(db, a.owner, r.assignment as Assignment));
        for (const s of r.submissions) {
          if (rowExists(db, "submissions", s.id)) continue;
          guard(a.src, s.id, () => insertSubmission(db, s.userId ?? a.owner, r.assignment.id, s as Submission));
        }
      }
    });

    report.counts = tableCounts(db);
    reconcile(db, expected, expectedSums, expectedUploads, opts.sourceDir, report);
    if (report.rejects.length > 0 || report.mismatches.length > 0) throw new ImportError(report);
  })();
  return report;
}

// Compares database counts and sums with the expected values from the JSON. Appends a line per mismatch.
function reconcile(db: Db, expected: Record<string, number>, expectedSums: Record<string, number>, expectedUploads: Set<string>, sourceDir: string, report: ImportReport): void {
  for (const [table, n] of Object.entries(expected)) {
    const actual = report.counts[table] ?? 0;
    if (actual !== n) report.mismatches.push(`${table}: JSON ${n}, database ${actual}`);
  }
  const sums = attemptSumsByUser(db);
  for (const [owner, n] of Object.entries(expectedSums)) {
    if ((sums[owner] ?? 0) !== n) report.mismatches.push(`skill attempts for ${owner}: JSON ${n}, database ${sums[owner] ?? 0}`);
  }
  const ip = integrityProblems(db);
  if (ip.integrity !== "ok") report.mismatches.push(`integrity_check: ${ip.integrity}`);
  if (ip.foreignKeyViolations > 0) report.mismatches.push(`foreign_key_check: ${ip.foreignKeyViolations} violations`);

  const dbNames = new Set<string>(uploadFileNames(db));
  const dirDir = path.join(sourceDir, "uploads");
  const dirNames = new Set<string>(fs.existsSync(dirDir) ? fs.readdirSync(dirDir).filter((f) => UPLOAD_NAME.test(f)) : []);
  const diff = (a: Set<string>, b: Set<string>) => [...a].filter((x) => !b.has(x));
  for (const f of diff(expectedUploads, dbNames)) report.mismatches.push(`upload ${f} is in JSON but not in the database`);
  for (const f of diff(dbNames, expectedUploads)) report.mismatches.push(`upload ${f} is in the database but not in JSON`);
  for (const f of diff(expectedUploads, dirNames)) report.mismatches.push(`upload ${f} is referenced but missing from uploads/`);
  for (const f of diff(dirNames, expectedUploads)) report.mismatches.push(`upload ${f} is in uploads/ but not referenced`);
}
