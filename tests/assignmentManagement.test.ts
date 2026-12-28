import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/apiPaths";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as listMine, POST as generate } from "@/app/api/assignments/route";
import { GET as adminList } from "@/app/api/admin/assignments/route";
import { GET as adminTemplates } from "@/app/api/admin/assignments/templates/route";
import { POST as adminAssign } from "@/app/api/admin/assignments/assign/route";
import { GET as adminTrends } from "@/app/api/admin/assignments/trends/route";
import { startDemoVisitor } from "@/lib/demoStore";
import { createSession } from "@/lib/auth/sessions";
import { summarizeTrends, MIN_TREND_SAMPLE } from "@/lib/assignmentTracking";
import { ASSIGNMENT_BANK } from "@/lib/assignmentBank";
import { nextPeriodStart, DEFAULT_SCHEDULE } from "@/lib/assignmentSchedule";
import { approvePending, PROFILE, PASSWORD, reqJson, cookieOf } from "./support/accounts";

// Route tests write to a throwaway directory, never to the real data/ folder. Real sessions are used, not a mocked requireAdmin.
vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "assignment-mgmt-test-"));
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

const NO_ID = "00000000-0000-4000-8000-000000000000";

// First sign-up is the admin; a learner signs up and is approved.
async function setup() {
  const adminRes = await signup(reqJson("/api/auth/signup", "POST", { name: "Admin", email: "admin@example.com", password: PASSWORD, profile: PROFILE }));
  const admin = cookieOf(adminRes);
  const learnerRes = await signup(reqJson("/api/auth/signup", "POST", { name: "Ana", email: "ana@example.com", password: PASSWORD, profile: PROFILE }));
  const learnerId = (await learnerRes.clone().json()).user.id as string;
  const learner = await approvePending(learnerRes, "ana@example.com", PASSWORD);
  return { admin, learner, learnerId };
}

const assign = (cookie: string | undefined, body: unknown) => adminAssign(reqJson("/api/admin/assignments/assign", "POST", body, cookie));

describe("learners cannot create assignments", () => {
  it("a learner gets 403 from POST /api/assignments generate", async () => {
    const { learner } = await setup();
    const res = await generate(reqJson("/api/assignments", "POST", { action: "generate", count: 3, seed: 1 }, learner));
    expect(res.status).toBe(403);
    expect((await listMine(reqJson("/api/assignments", "GET", undefined, learner))).status).toBe(200);
  });

  it("a demo visitor gets 403 from POST /api/assignments generate", async () => {
    await setup();
    const demoUser = await startDemoVisitor(new Date());
    const demoCookie = `mma_session=${await createSession(demoUser.id)}`;
    const res = await generate(reqJson("/api/assignments", "POST", { action: "generate", count: 3, seed: 1 }, demoCookie));
    expect(res.status).toBe(403);
  });

  it("an admin can still generate for their own account", async () => {
    const { admin } = await setup();
    const res = await generate(reqJson("/api/assignments", "POST", { action: "generate", count: 3, seed: 1 }, admin));
    expect(res.status).toBe(200);
  });
});

describe("admin assigns to a learner", () => {
  it("assigns a generated set and reports the next due date", async () => {
    const { admin, learnerId, learner } = await setup();
    const res = await assign(admin, { learnerId });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.assignment).toMatchObject({ learnerId, status: "open" });
    expect(body.nextDue).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body.nextDue).toBe(nextPeriodStart(new Date(), DEFAULT_SCHEDULE));
    const mine = await (await listMine(reqJson("/api/assignments", "GET", undefined, learner))).json();
    expect(mine.assignments).toHaveLength(1);
  });

  it("assigns a specific template and counts its use", async () => {
    const { admin, learnerId } = await setup();
    const tpl = await (await adminTemplates(reqJson("/api/admin/assignments/templates?stage=1&tier=easy", "GET", undefined, admin))).json();
    const id = tpl.templates[0].id as string;
    const ok = await assign(admin, { learnerId, templateId: id });
    expect(ok.status).toBe(201);
    const used = await (await adminTemplates(reqJson(`/api/admin/assignments/templates?id=${encodeURIComponent(id)}`, "GET", undefined, admin))).json();
    expect(used.template.timesUsed).toBe(1);
  });

  it("refuses a second open assignment with 409, and replace: true swaps it in", async () => {
    const { admin, learnerId } = await setup();
    expect((await assign(admin, { learnerId })).status).toBe(201);
    const second = await assign(admin, { learnerId });
    expect(second.status).toBe(409);
    expect((await second.json()).error).toMatch(/open assignment/);

    const replaced = await assign(admin, { learnerId, replace: true });
    expect(replaced.status).toBe(201);
    const list = await (await adminList(reqJson(`/api/admin/assignments?learnerId=${learnerId}`, "GET", undefined, admin))).json();
    expect(list.total).toBe(1);
    expect(list.assignments[0].status).toBe("open");
  });

  it("a new assignment is allowed once the open one has a submission", async () => {
    const { admin, learnerId } = await setup();
    expect((await assign(admin, { learnerId })).status).toBe(201);
    const list = await (await adminList(reqJson(`/api/admin/assignments?learnerId=${learnerId}`, "GET", undefined, admin))).json();
    expect(list.assignments[0].status).toBe("open");
    // Simulate completion through the store, the same path a learner submission takes.
    const { addSubmission } = await import("@/lib/assignmentStore");
    const { userDataDir } = await import("@/lib/apiPaths");
    const sub = { id: "00000000-0000-4000-8000-0000000000a1", submittedAt: new Date().toISOString(), answers: [], score: 0, total: 1, percent: 0,
      perItem: [], upload: null, status: "submitted" as const, teacher: { reviewedAt: null, overall: "", items: {} }, durationSec: 60 };
    await addSubmission(userDataDir(learnerId), list.assignments[0].id, sub);
    expect((await assign(admin, { learnerId })).status).toBe(201);
  });

  it("validates the body with 422 and fields", async () => {
    const { admin, learnerId } = await setup();
    const res = await assign(admin, { learnerId, replace: "yes" });
    expect(res.status).toBe(422);
    expect((await res.json()).fields.replace).toBeTruthy();
    const badSchedule = await assign(admin, { learnerId, schedule: { mode: "daily" } });
    expect(badSchedule.status).toBe(422);
    expect((await badSchedule.json()).fields.mode).toBeTruthy();
  });

  it("assigns the second Thursday when the monthly schedule is chosen", async () => {
    const { admin, learnerId } = await setup();
    const res = await assign(admin, { learnerId, schedule: { mode: "monthly", weekday: 4, week: 2 } });
    expect(res.status).toBe(201);
    expect((await res.json()).schedule).toEqual({ mode: "monthly", weekday: 4, week: 2 });
  });
});

describe("admin routes: access and ids", () => {
  it("every admin route gives a learner 403 and no session 401", async () => {
    const { learner, learnerId } = await setup();
    const calls: [string, () => Promise<Response>][] = [
      ["list", () => adminList(reqJson("/api/admin/assignments", "GET", undefined, learner))],
      ["templates", () => adminTemplates(reqJson("/api/admin/assignments/templates", "GET", undefined, learner))],
      ["assign", () => assign(learner, { learnerId })],
      ["trends", () => adminTrends(reqJson("/api/admin/assignments/trends", "GET", undefined, learner))],
    ];
    for (const [, call] of calls) expect((await call()).status).toBe(403);
    const anon = [
      await adminList(reqJson("/api/admin/assignments", "GET")),
      await adminTemplates(reqJson("/api/admin/assignments/templates", "GET")),
      await assign(undefined, { learnerId }),
      await adminTrends(reqJson("/api/admin/assignments/trends", "GET")),
    ];
    for (const res of anon) expect(res.status).toBe(401);
  });

  it("a demo visitor gets 403 on the admin routes", async () => {
    await setup();
    const demoUser = await startDemoVisitor(new Date());
    const cookie = `mma_session=${await createSession(demoUser.id)}`;
    expect((await adminList(reqJson("/api/admin/assignments", "GET", undefined, cookie))).status).toBe(403);
    expect((await assign(cookie, { learnerId: demoUser.id })).status).toBe(403);
  });

  it("malformed or unknown ids give 404", async () => {
    const { admin, learnerId } = await setup();
    expect((await assign(admin, { learnerId: "not-a-uuid" })).status).toBe(404);
    expect((await assign(admin, { learnerId: NO_ID })).status).toBe(404);
    expect((await adminList(reqJson("/api/admin/assignments?learnerId=bad", "GET", undefined, admin))).status).toBe(404);
    expect((await adminList(reqJson(`/api/admin/assignments?learnerId=${NO_ID}`, "GET", undefined, admin))).status).toBe(404);
    expect((await adminTemplates(reqJson("/api/admin/assignments/templates?id=s9-nope", "GET", undefined, admin))).status).toBe(404);
    expect((await assign(admin, { learnerId, templateId: "s9-nope" })).status).toBe(404);
  });

  it("bad filters give 422 with fields", async () => {
    const { admin } = await setup();
    const res = await adminList(reqJson("/api/admin/assignments?status=late&stage=9", "GET", undefined, admin));
    expect(res.status).toBe(422);
    const fields = (await res.json()).fields;
    expect(fields.status).toBeTruthy();
    expect(fields.stage).toBeTruthy();
  });

  it("the template list filters by stage and tier", async () => {
    const { admin } = await setup();
    const body = await (await adminTemplates(reqJson("/api/admin/assignments/templates?stage=2&tier=hard&pageSize=100", "GET", undefined, admin))).json();
    expect(body.total).toBe(ASSIGNMENT_BANK.filter((t) => t.stage === 2 && t.tier === "hard").length);
    expect(body.templates.every((t: { stage: number; tier: string }) => t.stage === 2 && t.tier === "hard")).toBe(true);
  });
});

describe("trends", () => {
  it("says there is not enough data when nothing has been assigned", async () => {
    const { admin } = await setup();
    const body = await (await adminTrends(reqJson("/api/admin/assignments/trends", "GET", undefined, admin))).json();
    expect(body.enoughData).toBe(false);
    expect(body.message).toBe("Not enough data yet: no assignments have been made.");
    expect(body.overall.completionRate).toBeNull();
  });

  it("summarizeTrends hides averages below the minimum sample", () => {
    const row = (done: boolean, pct: number) => ({ templateId: "t1", skills: ["x2" as const], submitted: done, percent: done ? pct : null, durationSec: done ? 120 : null });
    const few = summarizeTrends([row(true, 100), row(false, 0)]);
    expect(few.enoughData).toBe(false);
    expect(few.message).toMatch(/1 of 3 completed/);
    const many = summarizeTrends(Array.from({ length: MIN_TREND_SAMPLE }, () => row(true, 50)));
    expect(many.enoughData).toBe(true);
    expect(many.overall.avgPercent).toBe(50);
    expect(many.overall.avgDurationSec).toBe(120);
    expect(many.bySkill[0].key).toBe("x2");
  });
});
