import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import type { DrillSpec, LearnerState } from "@/core/types";
import { initialState } from "@/lib/state";
import { emptyProgress, SKILL_ORDER, type SkillId, type SkillProgress } from "@/lib/skills";
import { DEFAULT_RULES } from "@/lib/rules";
import { sectionOpen, sectionStatuses, sectionSummary, lockedSentence, FOUNDATIONS_ITEMS } from "@/lib/sections";
import { writeJsonAtomic, readJson } from "@/lib/atomicJson";
import { GET as stateGET, PUT } from "@/app/api/state/route";
import { GET as foundationsGET, POST as foundationsPOST } from "@/app/api/state/foundations/route";
import { expectedAnswer } from "@/lib/grading";
import { POST as overridePOST, GET as overrideGET } from "@/app/api/admin/users/[id]/sections/route";

const NOW = "2026-12-28T10:00:00.000Z";
const LEARNER = "00000000-0000-4000-8000-000000000001";
const ADMIN = "00000000-0000-4000-8000-0000000000aa";

// Test-only: a throwaway data root, and a switchable caller (learner, admin or demo).
const env = vi.hoisted(() => ({ root: "", caller: { id: "", role: "learner" as "learner" | "admin", isDemo: false } }));

vi.mock("@/lib/apiPaths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiPaths")>();
  const p = await import("node:path");
  return {
    ...actual,
    userDataDir: (id: string) => p.join(env.root, "users", id),
    RULES_FILE: p.join(env.root, "rules.json"),
    PATH_FILE: p.join(env.root, "path.json"),
  };
});

vi.mock("@/lib/auth/guard", async () => {
  const { NextResponse: NR } = await import("next/server");
  const p = await import("node:path");
  const ctx = () => {
    const user = { id: env.caller.id, role: env.caller.role, isDemo: env.caller.isDemo, email: "t@example.com", name: "T", profile: {}, createdAt: NOW };
    return { user, userDir: p.join(env.root, "users", env.caller.id) };
  };
  return {
    requireSection: async () => ctx(),
    requireUser: async () => ctx(),
    requireAdmin: async () => (env.caller.role === "admin" ? ctx() : NR.json({ error: "Admins only" }, { status: 403 })),
    authErrorResponse: () => null,
  };
});

vi.mock("@/lib/auth/userStore", () => ({
  findUserById: (id: string) => (id === LEARNER ? { id: LEARNER, role: "learner", isDemo: false, name: "Learner", email: "l@example.com", createdAt: NOW } : undefined),
  toPublic: (u: unknown) => u,
}));

// Learner with every skill of the listed stages unlocked and at the accuracy target.
const mastered = (stages: number[]): LearnerState => {
  const skills: Partial<Record<SkillId, SkillProgress>> = {};
  const unlocked: SkillId[] = [];
  for (const s of SKILL_ORDER) {
    const stage = stageOf(s);
    if (!stages.includes(stage)) continue;
    unlocked.push(s);
    skills[s] = { ...emptyProgress(), attempts: 20, correct: 20, last20: Array(20).fill(true) };
  }
  // Mastery is only reachable after the Foundations check, so the fixture passes it.
  const sections = { foundationsCheck: { correct: 10, total: FOUNDATIONS_ITEMS, attempts: 1, passed: true, passedAt: NOW } };
  return { ...initialState(new Date(NOW)), unlocked, skills, sections, updatedAt: NOW };
};
const STAGE: Record<string, number> = { x2: 1, x11: 1, x12: 1, x5: 1, x6: 1, x7: 1, x9: 1, x8: 1, x4: 1, x3: 1, eleven_add: 2, mod9: 2, ut_2x2: 3, ut_3x2: 3, ut_4x3: 3, div_1digit: 4, square: 4, x25: 5, x125: 5, complement: 5 };
const stageOf = (s: SkillId) => STAGE[s];

const later = (ms = 1000) => new Date(Date.parse(NOW) + ms).toISOString();
const writeLearner = (state: LearnerState) => writeJsonAtomic(path.join(env.root, "users", LEARNER, "user-state.json"), state);
const readLearner = () => readJson<LearnerState>(path.join(env.root, "users", LEARNER, "user-state.json"));
const put = (body: unknown): Promise<Response> => PUT(new Request("http://localhost/api/state", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const ctxOf = (id: string) => ({ params: Promise.resolve({ id }) });
const postJson = (url: string, body: unknown) => new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
// Plays one server-issued set: the first `correct` items get the true answer, the rest a wrong one.
async function runCheck(correct: number): Promise<Response> {
  const issued = (await (await foundationsGET(new Request("http://localhost/api/state/foundations"))).json()) as { setId: string; items: { spec: DrillSpec }[] };
  const answers = issued.items.map((it, i) => (i < correct ? expectedAnswer(it.spec) : "-1"));
  return foundationsPOST(postJson("/api/state/foundations", { setId: issued.setId, answers }));
}

beforeEach(() => {
  env.root = fs.mkdtempSync(path.join(os.tmpdir(), "sections-test-"));
  env.caller = { id: LEARNER, role: "learner", isDemo: false };
  fs.mkdirSync(path.join(env.root, "users", LEARNER), { recursive: true });
  writeLearner(initialState(new Date(NOW)));
});

describe("section gates (pure)", () => {
  it("Foundations is open; Stage 1 stays locked until the Foundations check passes", () => {
    const s = initialState(new Date(NOW));
    const st = sectionStatuses(s);
    expect(st[0].status).toBe("current");
    expect(st[1].status).toBe("locked");
    expect(st[1].lockedText).toBe("Complete the Foundations check to open Stage 1");
    expect(sectionOpen(s, 1)).toBe(false);
  });

  it("Stage 1 opens once the Foundations check passes", () => {
    const s = { ...initialState(new Date(NOW)), sections: { foundationsCheck: { correct: 8, total: FOUNDATIONS_ITEMS, attempts: 1, passed: true, passedAt: NOW } } };
    const st = sectionStatuses(s);
    expect(st[0].status).toBe("complete");
    expect(st[1].status).toBe("current");
    expect(sectionSummary(st)).toBe("Section 2 of 7 · Stage 1 Foundations · Next stage opens when this section is complete");
  });

  it("Errors and Remediations is not Complete on a fresh account (an empty tag map is not a pass)", () => {
    const st = sectionStatuses(initialState(new Date(NOW)));
    expect(st[6]).toMatchObject({ status: "locked", lockedText: "Complete Stage 5 to open Errors and Remediations" });
  });

  it("Errors and Remediations is not Complete while an error tag is open after Stage 5", () => {
    const s = { ...mastered([1, 2, 3, 4, 5]), openErrorTags: { digit_sum_mismatch: 2 } } as LearnerState;
    expect(sectionStatuses(s)[6].status).toBe("current");
    expect(sectionStatuses({ ...s, openErrorTags: {} } as LearnerState)[6].status).toBe("complete");
  });

  it("Errors and Remediations opens only after the Stage 5 target", () => {
    const s = mastered([1, 2, 3, 4]);
    expect(sectionOpen(s, 5)).toBe(true);
    expect(sectionOpen(s, 6)).toBe(false);
    expect(lockedSentence(6)).toBe("Complete Stage 5 to open Errors and Remediations");
    const done = mastered([1, 2, 3, 4, 5]);
    expect(sectionOpen(done, 6)).toBe(true);
  });

  it("the demo is never locked", () => {
    const st = sectionStatuses(initialState(new Date(NOW)), DEFAULT_RULES, undefined, true);
    expect(st.every((x) => x.status !== "locked")).toBe(true);
  });
});

describe("state route", () => {
  it("refuses a save that unlocks Stage 2 before Stage 1 is complete (422)", async () => {
    // Foundations passed, but Stage 1 is not finished: x2 is only just unlocked.
    writeLearner({ ...initialState(new Date(NOW)), sections: { foundationsCheck: { correct: 10, total: FOUNDATIONS_ITEMS, attempts: 1, passed: true, passedAt: NOW } } });
    const stored = readLearner()!;
    const res = await put({ ...stored, unlocked: [...stored.unlocked, "eleven_add"], updatedAt: later() });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toContain("Stage 1");
  });

  it("refuses practice in Stage 1 before the Foundations check passes (422)", async () => {
    const stored = readLearner()!;
    const practised = { ...stored, skills: { x2: { ...emptyProgress(), attempts: 1, correct: 1, last20: [true] } }, updatedAt: later() };
    const res = await put(practised);
    expect(res.status).toBe(422);
    expect((await res.json()).error).toContain("Complete the Foundations check to open Stage 1");
  });

  it("refuses an override written by a learner's own save (422)", async () => {
    const stored = readLearner()!;
    const res = await put({ ...stored, updatedAt: later(), sections: { overrides: [{ section: 1, by: LEARNER, at: later(), note: "self" }] } });
    expect(res.status).toBe(422);
  });
});

describe("foundations check", () => {
  it("a failed check can be retried, and a pass stays passed", async () => {
    const first = await runCheck(5);
    expect(first.status).toBe(200);
    expect((await first.json()).passed).toBe(false);
    const second = await runCheck(9);
    const body = (await second.json()) as { passed: boolean; attempts: number };
    expect(body.passed).toBe(true);
    expect(body.attempts).toBe(2);
    const third = await runCheck(2);
    expect(((await third.json()) as { passed: boolean }).passed).toBe(true);
    expect(readLearner()!.sections?.foundationsCheck?.passed).toBe(true);
  });

  it("a forged score is refused (422) and passes nothing", async () => {
    const res = await foundationsPOST(postJson("/api/state/foundations", { correct: 10, total: FOUNDATIONS_ITEMS }));
    expect(res.status).toBe(422);
    expect(readLearner()!.sections?.foundationsCheck).toBeUndefined();
  });

  it("a submission with an unknown set id is refused (422)", async () => {
    const res = await foundationsPOST(postJson("/api/state/foundations", { setId: "not-a-set", answers: Array(FOUNDATIONS_ITEMS).fill("0") }));
    expect(res.status).toBe(422);
    expect(readLearner()!.sections?.foundationsCheck).toBeUndefined();
  });

  it("a valid set passes only with its correct answers", async () => {
    const issued = (await (await foundationsGET(new Request("http://localhost/api/state/foundations"))).json()) as { setId: string; items: { spec: DrillSpec }[] };
    const answers = issued.items.map(() => "-1");
    const res = await foundationsPOST(postJson("/api/state/foundations", { setId: issued.setId, answers }));
    expect(((await res.json()) as { passed: boolean; correct: number })).toMatchObject({ passed: false, correct: 0 });
  });

  it("a second submission of the same set is refused (409)", async () => {
    const issued = (await (await foundationsGET(new Request("http://localhost/api/state/foundations"))).json()) as { setId: string; items: { spec: DrillSpec }[] };
    const answers = issued.items.map((it) => expectedAnswer(it.spec));
    const first = await foundationsPOST(postJson("/api/state/foundations", { setId: issued.setId, answers }));
    expect(((await first.json()) as { passed: boolean }).passed).toBe(true);
    const again = await foundationsPOST(postJson("/api/state/foundations", { setId: issued.setId, answers }));
    expect(again.status).toBe(409);
  });

  it("opens Stage 1 for the learner once the check passes", async () => {
    await runCheck(10);
    const stored = readLearner()!;
    const res = await put({ ...stored, skills: { x2: { ...emptyProgress(), attempts: 1, correct: 1, last20: [true] } }, updatedAt: later() });
    expect(res!.status).toBe(200);
  });
});

describe("section statuses in order (BUG-020)", () => {
  it("Stage 1 to 5 mastered with no Foundations check: nothing after Foundations is Complete", () => {
    const st = sectionStatuses({ ...mastered([1, 2, 3, 4, 5]), sections: undefined });
    expect(st.map((x) => x.status)).toEqual(["current", "locked", "locked", "locked", "locked", "locked", "locked"]);
  });

  it("Stage 5 mastered alone with the check passed: Errors is Locked, not Complete", () => {
    const st = sectionStatuses(mastered([5]));
    expect(st[6].status).toBe("locked");
    expect(st[5].status).not.toBe("complete");
  });

  it("a Stage 2 section mastered after a closed Stage 1 is not Complete", () => {
    const base = mastered([2]);
    const st = sectionStatuses({ ...base, sections: { foundationsCheck: { correct: 10, total: FOUNDATIONS_ITEMS, attempts: 1, passed: false, passedAt: null } } });
    expect(st[2].status).toBe("locked");
  });

  it("a fully mastered learner has every section Complete", () => {
    expect(sectionStatuses(mastered([1, 2, 3, 4, 5])).map((x) => x.status)).toEqual(["complete", "complete", "complete", "complete", "complete", "complete", "complete"]);
  });
});

describe("malformed sections (BUG-022)", () => {
  it("does not throw on a malformed sections value (Learn page render)", () => {
    const base = initialState(new Date(NOW));
    for (const sections of [{ overrides: 5 }, { overrides: "x" }, 5, "text", null, { foundationsCheck: 3 }]) {
      expect(() => sectionStatuses({ ...base, sections } as unknown as LearnerState)).not.toThrow();
    }
  });

  it("PUT with overrides as a number returns 422 naming sections, not a 500", async () => {
    const stored = readLearner()!;
    const res = await put({ ...stored, sections: { overrides: 5 }, updatedAt: later() });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toContain("sections.overrides");
  });

  it("PUT with a malformed foundationsCheck returns 422", async () => {
    const stored = readLearner()!;
    const res = await put({ ...stored, sections: { foundationsCheck: { passed: "yes" } }, updatedAt: later() });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toContain("sections.foundationsCheck");
  });

  it("a corrupt sections record on disk is an unreadable state (500 JSON), not a crash", async () => {
    const file = path.join(env.root, "users", LEARNER, "user-state.json");
    writeJsonAtomic(file, { ...readLearner(), sections: { overrides: 5 } });
    const res = await stateGET(new Request("http://localhost/api/state"));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("state file unreadable");
  });
});

describe("admin override", () => {
  it("a learner cannot call the admin route (403)", async () => {
    env.caller = { id: LEARNER, role: "learner", isDemo: false };
    const res = (await overridePOST(postJson(`/api/admin/users/${LEARNER}/sections`, { section: 1 }), ctxOf(LEARNER)))!;
    expect(res.status).toBe(403);
  });

  it("an admin override opens the next section for the learner, and the learner's own save then works", async () => {
    env.caller = { id: ADMIN, role: "admin", isDemo: false };
    const res = (await overridePOST(postJson(`/api/admin/users/${LEARNER}/sections`, { section: 1, note: "Verbal check" }), ctxOf(LEARNER)))!;
    expect(res.status).toBe(200);
    const stored = readLearner()!;
    expect(stored.sections?.overrides?.[0]).toMatchObject({ section: 1, by: ADMIN, note: "Verbal check" });
    expect(stored.updatedAt).toBe(NOW); // the override keeps the learner's updatedAt
    env.caller = { id: LEARNER, role: "learner", isDemo: false };
    const save = await put({ ...stored, skills: { x2: { ...emptyProgress(), attempts: 1, correct: 1, last20: [true] } }, updatedAt: later() });
    expect(save!.status).toBe(200);
  });

  it("refuses an override body over 256 KB (413)", async () => {
    env.caller = { id: ADMIN, role: "admin", isDemo: false };
    const big = JSON.stringify({ section: 1, note: "x".repeat(300 * 1024) });
    const res = (await overridePOST(new Request(`http://localhost/api/admin/users/${LEARNER}/sections`, { method: "POST", headers: { "content-type": "application/json" }, body: big }), ctxOf(LEARNER)))!;
    expect(res.status).toBe(413);
    expect(readLearner()!.sections?.overrides).toBeUndefined();
  });

  it("the override route reports every section's status to an admin", async () => {
    env.caller = { id: ADMIN, role: "admin", isDemo: false };
    const res = (await overrideGET(new Request("http://localhost/x"), ctxOf(LEARNER)))!;
    const body = await res.json() as { sections: { status: string }[] };
    expect(body.sections[0].status).toBe("current");
    expect(body.sections[1].status).toBe("locked");
  });
});
