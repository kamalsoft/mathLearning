import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/apiPaths";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as signin } from "@/app/api/auth/signin/route";
import { GET as listForMe } from "@/app/api/messages/route";
import { POST as markRead } from "@/app/api/messages/[id]/read/route";
import { POST as postMessage } from "@/app/api/admin/messages/route";
import { createMessage, isVisible, loadMessages, markMessageRead, messagesForUser, MESSAGE_KEEP, type Message } from "@/lib/messageStore";
import { PATCH as patchUser } from "@/app/api/admin/users/[id]/route";
import { PROFILE, PASSWORD, reqJson, cookieOf, params, approvePending } from "./support/accounts";

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "messages-test-"));
  return {
    ...actual,
    DATA_DIR: dir,
    UPLOADS_DIR: p.join(dir, "uploads"),
    USERS_FILE: p.join(dir, "users.json"),
    SESSIONS_FILE: p.join(dir, "sessions.json"),
    STATE_FILE: p.join(dir, "user-state.json"),
    ATTEMPTS_FILE: p.join(dir, "quiz-attempts.json"),
    SESSION_LOG_FILE: p.join(dir, "session-logs.json"),
    ASSIGNMENTS_FILE: p.join(dir, "assignments.json"),
    RULES_FILE: p.join(dir, "rules.json"),
    PATH_FILE: p.join(dir, "path.json"),
    MESSAGES_FILE: p.join(dir, "messages.json"),
    userDataDir: (id: string) => p.join(dir, "users", id),
  };
});

beforeEach(() => {
  for (const f of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, f), { recursive: true, force: true });
});

const base = { createdAt: "2026-12-28T10:00:00.000Z", title: "t", body: "b", from: "admin", readBy: [] as string[] };
const msg = (over: Partial<Message>): Message => ({ id: over.id ?? "m", audience: "all", ...base, ...over });

// Admin plus two approved learners: "Ana" in group "Cohort A", "Ben" with no group.
async function world() {
  const adminRes = await signup(reqJson("/api/auth/signup", "POST", { name: "Admin", email: "admin@example.com", password: PASSWORD, profile: PROFILE }));
  const admin = cookieOf(adminRes);
  const adminId = (await adminRes.json()).user.id as string;
  const anaRes = await signup(reqJson("/api/auth/signup", "POST", { name: "Ana", email: "ana@example.com", password: PASSWORD, profile: PROFILE }));
  const ana = await approvePending(anaRes, "ana@example.com", PASSWORD);
  const anaId = (await anaRes.json()).user.id as string;
  const benRes = await signup(reqJson("/api/auth/signup", "POST", { name: "Ben", email: "ben@example.com", password: PASSWORD, profile: PROFILE }));
  const ben = await approvePending(benRes, "ben@example.com", PASSWORD);
  const benId = (await benRes.json()).user.id as string;
  await patchUser(reqJson(`/api/admin/users/${anaId}`, "PATCH", { group: "Cohort A" }, admin), params({ id: anaId }));
  return { admin, adminId, ana, anaId, ben, benId };
}

describe("visibility by audience", () => {
  it("all reaches everyone; group only its members; user only that account", () => {
    const everyone = msg({ audience: "all" });
    const cohort = msg({ audience: "group", group: "Cohort A" });
    const one = msg({ audience: "user", userId: "u-ana" });
    const ana = { id: "u-ana", group: "Cohort A" };
    const ben = { id: "u-ben", group: null };
    expect(isVisible(everyone, ben)).toBe(true);
    expect(isVisible(cohort, ana)).toBe(true);
    expect(isVisible(cohort, ben)).toBe(false);
    expect(isVisible(one, ana)).toBe(true);
    expect(isVisible(one, ben)).toBe(false);
  });

  it("a user with no group never matches a group message", () => {
    expect(isVisible(msg({ audience: "group", group: "" }), { id: "x", group: null })).toBe(false);
  });
});

describe("create, validate and list", () => {
  it("rejects a group that no learner belongs to and a target user who is not approved", async () => {
    const w = await world();
    await expect(createMessage({ title: "x", body: "y", audience: "group", group: "Nobody" }, w.adminId)).rejects.toMatchObject({ status: 422 });
    await expect(createMessage({ title: "x", body: "y", audience: "user", userId: "missing" }, w.adminId)).rejects.toMatchObject({ status: 422 });
  });

  it("the POST route validates title and body length and returns field errors", async () => {
    const w = await world();
    const res = await postMessage(reqJson("/api/admin/messages", "POST", { title: "t".repeat(121), body: "ok", audience: "all" }, w.admin));
    expect(res.status).toBe(422);
    expect((await res.json()).fields).toHaveProperty("title");
  });

  it("learners see only their visible messages, newest first, with a read flag and no readBy list", async () => {
    const w = await world();
    await postMessage(reqJson("/api/admin/messages", "POST", { title: "Old", body: "all", audience: "all" }, w.admin));
    await postMessage(reqJson("/api/admin/messages", "POST", { title: "Cohort", body: "g", audience: "group", group: "Cohort A" }, w.admin));
    await postMessage(reqJson("/api/admin/messages", "POST", { title: "Just Ben", body: "u", audience: "user", userId: w.benId }, w.admin));

    const ana = await (await listForMe(reqJson("/api/messages", "GET", undefined, w.ana))).json();
    expect(ana.messages.map((m: { title: string }) => m.title)).toEqual(["Cohort", "Old"]);
    expect(ana.messages[0]).toMatchObject({ read: false });
    expect(JSON.stringify(ana)).not.toContain("readBy");

    const ben = await (await listForMe(reqJson("/api/messages", "GET", undefined, w.ben))).json();
    expect(ben.messages.map((m: { title: string }) => m.title)).toEqual(["Just Ben", "Old"]);
  });

  it("keeps only the last 200 messages", async () => {
    const w = await world();
    for (let i = 0; i < MESSAGE_KEEP + 2; i++) await createMessage({ title: `m${i}`, body: "b", audience: "all" }, w.adminId);
    const store = loadMessages();
    expect(store.messages).toHaveLength(MESSAGE_KEEP);
    expect(store.messages[0].title).toBe("m2");
  });
});

describe("read marking", () => {
  it("adds the reader's id once and sets the read flag", async () => {
    const w = await world();
    const m = await createMessage({ title: "Hi", body: "all", audience: "all" }, w.adminId);
    const res = await markRead(reqJson(`/api/messages/${m.id}/read`, "POST", undefined, w.ana), params({ id: m.id }));
    expect(res.status).toBe(200);
    await markMessageRead(m.id, { id: w.anaId, group: "Cohort A" });
    expect(loadMessages().messages[0].readBy).toEqual([w.anaId]);
    const after = messagesForUser({ id: w.anaId, group: "Cohort A" });
    expect(after[0].read).toBe(true);
  });

  it("refuses to mark a message the caller cannot see (404) and never records their id", async () => {
    const w = await world();
    const m = await createMessage({ title: "Just Ben", body: "u", audience: "user", userId: w.benId }, w.adminId);
    const res = await markRead(reqJson(`/api/messages/${m.id}/read`, "POST", undefined, w.ana), params({ id: m.id }));
    expect(res.status).toBe(404);
    expect(loadMessages().messages[0].readBy).toEqual([]);
  });

  it("learners cannot list or post admin messages (403)", async () => {
    const w = await world();
    const { GET: adminList } = await import("@/app/api/admin/messages/route");
    expect((await adminList(reqJson("/api/admin/messages", "GET", undefined, w.ana))).status).toBe(403);
    expect((await postMessage(reqJson("/api/admin/messages", "POST", { title: "x", body: "y", audience: "all" }, w.ben))).status).toBe(403);
  });
});
