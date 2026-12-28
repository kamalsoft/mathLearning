// Pure helpers for the admin console and the learner inbox. Client-safe: no node imports.
import type { PathConfig, PathStageKey } from "./path";
import { PATH_STAGES } from "./path";
import type { SkillId } from "./skills";

export const TITLE_MAX = 120;
export const BODY_MAX = 2000;
export const GROUP_MAX = 40;

// Swap an item with its neighbour. Out-of-range moves return the list unchanged.
export function moveItem<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return [...list];
  const out = [...list];
  [out[index], out[to]] = [out[to], out[index]];
  return out;
}

// Move one skill to the end of another stage. Source and target stages are rewritten; nothing else changes.
export function moveToStage(path: PathConfig, skill: SkillId, to: PathStageKey): PathConfig {
  const stages = { ...path.stages } as Record<PathStageKey, SkillId[]>;
  for (const k of PATH_STAGES) stages[k] = stages[k].filter((s) => s !== skill);
  stages[to] = [...stages[to], skill];
  return { ...path, stages };
}

export function unreadCount(messages: readonly { read: boolean }[]): number {
  return messages.filter((m) => !m.read).length;
}

export interface MessageDraft { title: string; body: string; audience: "all" | "group" | "user"; group: string; userId: string }

// Same limits the server enforces, checked before sending so the admin sees the problem next to the field.
export function validateMessageDraft(d: MessageDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = d.title.trim();
  if (!title) errors.title = "Add a title.";
  else if (title.length > TITLE_MAX) errors.title = `Title must be ${TITLE_MAX} characters or fewer.`;
  if (!d.body.trim()) errors.body = "Write a message.";
  else if (d.body.length > BODY_MAX) errors.body = `Message must be ${BODY_MAX} characters or fewer.`;
  if (d.audience === "group" && !d.group.trim()) errors.group = "Choose a group.";
  if (d.audience === "user" && !d.userId) errors.userId = "Choose a learner.";
  return errors;
}

// Group names: trimmed, up to 40 characters. Empty input clears the group (null).
export function parseGroup(raw: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const value = raw.trim();
  if (value.length > GROUP_MAX) return { ok: false, error: `Group must be ${GROUP_MAX} characters or fewer.` };
  return { ok: true, value: value || null };
}

// Fetch wrapper for admin screens. 403 becomes the friendly access message instead of an error screen.
export const ACCESS_MESSAGE = "Admin area: ask the administrator for access.";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; fields?: Record<string, string> };

export async function requestJson<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      ...init,
      headers: init?.body ? { "content-type": "application/json", ...(init.headers ?? {}) } : init?.headers,
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> } & T;
    if (res.ok) return { ok: true, data: body };
    const error = res.status === 403 ? ACCESS_MESSAGE : body.error ?? `Request failed (HTTP ${res.status}).`;
    return { ok: false, status: res.status, error, fields: body.fields };
  } catch {
    return { ok: false, status: 0, error: "Could not reach the server. Check your connection and try again." };
  }
}

// One row of GET /api/admin/users (PublicUser plus status and a per-learner summary).
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  isDemo?: boolean;
  role: "admin" | "learner";
  status: "pending" | "approved" | "rejected" | "paused" | "disabled";
  group: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  profile: { ageBand: string; studyLevel: string; goal: string; dailyMinutes: number; timezone: string; reminders: boolean };
  summary: { skillsMastered: number; drills: number; quizAttempts: number };
}

export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString() : "Never");
