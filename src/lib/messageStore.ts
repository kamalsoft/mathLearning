// Admin messages in data/messages.json: { schemaVersion: 1, messages: Message[] }. Writes run through one promise queue. Keeps the last 200.
import { randomUUID } from "node:crypto";
import { MESSAGES_FILE } from "./apiPaths";
import { readJson, StateFileError, writeJsonAtomic } from "./atomicJson";
import { effectiveStatus, GROUP_MAX, loadUsers, type PublicUser, type User } from "./auth/userStore";
import { getDb, inTransaction, sqliteStore } from "./db/connection";
import { insertMessage, listAllMessages, listVisibleMessages, markRead } from "./db/repositories/messages";

export const MESSAGE_KEEP = 200;
export const TITLE_MAX = 120;
export const BODY_MAX = 2000;
export const AUDIENCES = ["all", "group", "user"] as const;
export type Audience = (typeof AUDIENCES)[number];

export interface Message {
  id: string;
  createdAt: string;
  title: string;
  body: string;
  audience: Audience;
  group?: string;
  userId?: string;
  from: string;
  readBy: string[];
}

interface MessagesFile { schemaVersion: 1; messages: Message[] }

export class MessageError extends Error {
  constructor(message: string, public readonly status: 400 | 404 | 422, public readonly fields?: Record<string, string>) {
    super(message);
    this.name = "MessageError";
  }
}

export function loadMessages(file: string = MESSAGES_FILE): MessagesFile {
  if (sqliteStore()) return { schemaVersion: 1, messages: listAllMessages(getDb()) };
  const raw = readJson<MessagesFile>(file);
  if (raw === null) return { schemaVersion: 1, messages: [] };
  if (typeof raw !== "object" || raw === null || raw.schemaVersion !== 1 || !Array.isArray(raw.messages)) throw new StateFileError(file);
  return raw;
}

// Visibility rule: "all" reaches everyone, "group" reaches members of that group, "user" reaches one account.
export function isVisible(m: Message, user: Pick<PublicUser, "id" | "group">): boolean {
  if (m.audience === "all") return true;
  if (m.audience === "group") return user.group != null && m.group === user.group;
  return m.userId === user.id;
}

// Newest first, with a read flag and no readBy list (learners do not see who else read a message).
export function messagesForUser(user: Pick<PublicUser, "id" | "group">, file?: string) {
  if (sqliteStore()) return listVisibleMessages(getDb(), user.id, user.group ?? null).map(({ readBy, ...m }) => ({ ...m, read: readBy.includes(user.id) }));
  return loadMessages(file).messages
    .filter((m) => isVisible(m, user))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map(({ readBy, ...m }) => ({ ...m, read: readBy.includes(user.id) }));
}

let queue: Promise<unknown> = Promise.resolve();
function serialize<T>(task: () => T): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => undefined);
  return run;
}

export interface MessageInput { title: unknown; body: unknown; audience: unknown; group?: unknown; userId?: unknown }

// Validates an admin message and its target against the current accounts. Returns the stored shape or throws MessageError.
function validate(input: MessageInput, users: User[]): Omit<Message, "id" | "createdAt" | "from" | "readBy"> {
  const fields: Record<string, string> = {};
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (title.length < 1 || title.length > TITLE_MAX) fields.title = `title must be 1 to ${TITLE_MAX} characters`;
  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (body.length < 1 || body.length > BODY_MAX) fields.body = `body must be 1 to ${BODY_MAX} characters`;
  if (!(AUDIENCES as readonly unknown[]).includes(input.audience)) fields.audience = "audience must be all, group or user";
  const audience = input.audience as Audience;
  const out = { title, body, audience } as Omit<Message, "id" | "createdAt" | "from" | "readBy">;

  if (audience === "group") {
    const group = typeof input.group === "string" ? input.group.trim() : "";
    if (group.length < 1 || group.length > GROUP_MAX) fields.group = `group must be 1 to ${GROUP_MAX} characters`;
    else if (!users.some((u) => u.group === group)) fields.group = "no learners are in that group";
    else out.group = group;
  } else if (audience === "user") {
    const target = users.find((u) => u.id === input.userId);
    if (typeof input.userId !== "string" || !target) fields.userId = "choose an existing user";
    else if (effectiveStatus(target) !== "approved") fields.userId = "that user is not approved";
    else out.userId = target.id;
  }
  if (Object.keys(fields).length > 0) throw new MessageError("Please fix the highlighted fields.", 422, fields);
  return out;
}

export function createMessage(input: MessageInput, fromUserId: string, file: string = MESSAGES_FILE): Promise<Message> {
  // SQLite: the target checks (users, groups) and the insert share one transaction.
  return serialize(() => inTransaction(() => {
    const draft = validate(input, loadUsers());
    const message: Message = { id: randomUUID(), createdAt: new Date().toISOString(), ...draft, from: fromUserId, readBy: [] };
    if (sqliteStore()) {
      insertMessage(getDb(), message);
      return message;
    }
    const store = loadMessages(file);
    store.messages = [...store.messages, message].slice(-MESSAGE_KEEP);
    writeJsonAtomic(file, store);
    return message;
  }));
}

// Adds the reader's id to readBy. Only messages visible to that user can be marked; others are reported as not found.
export function markMessageRead(id: string, user: Pick<PublicUser, "id" | "group">, file: string = MESSAGES_FILE): Promise<void> {
  return serialize(() => {
    if (sqliteStore()) {
      if (!markRead(getDb(), id, user.id, user.group ?? null, new Date().toISOString())) throw new MessageError("message not found", 404);
      return;
    }
    const store = loadMessages(file);
    const m = store.messages.find((x) => x.id === id);
    if (!m || !isVisible(m, user)) throw new MessageError("message not found", 404);
    if (!m.readBy.includes(user.id)) {
      m.readBy.push(user.id);
      writeJsonAtomic(file, store);
    }
  });
}

// Maps MessageError to a JSON response. Returns null for anything else so the caller can try the auth mapping or rethrow.
export function messageErrorResponse(err: unknown): Response | null {
  if (!(err instanceof MessageError)) return null;
  return Response.json(err.fields ? { error: err.message, fields: err.fields } : { error: err.message }, { status: err.status });
}
