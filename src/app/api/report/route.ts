import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { StateFileError } from "@/lib/atomicJson";
import { requireSection } from "@/lib/auth/guard";
import { summarizeAttempt, type QuizItemResult } from "@/lib/reportScoring";
import { SKILL_ORDER, type SkillId } from "@/lib/skills";
import { readJsonBody } from "@/lib/validateState";
import { appendAttempt, appendSessionLog, countSessionLogsSince, readAttempts } from "@/lib/userDataStore";
import { StoreValidationError } from "@/lib/db/errors";
import { demoItemsFor } from "@/lib/demoAccessStore";
import { DEMO_PRACTICE_LIMIT, DEMO_PRACTICE_LIMIT_TEXT, DEMO_PRACTICE_WINDOW_MS } from "@/lib/demoAccess";

export const runtime = "nodejs";

interface SessionFile { schemaVersion: 1; sessions: unknown[] }

const UNREADABLE = () => NextResponse.json({ error: "state file unreadable" }, { status: 500 });

export async function GET(request: Request) {
  const auth = await requireSection(request, "report");
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json({ schemaVersion: 1, attempts: readAttempts(auth.userDir) });
  } catch (err) {
    if (err instanceof StateFileError) return UNREADABLE();
    throw err;
  }
}

function validItem(i: unknown): i is QuizItemResult {
  if (typeof i !== "object" || i === null) return false;
  const x = i as QuizItemResult;
  return SKILL_ORDER.includes(x.skill) && typeof x.correct === "boolean" &&
    Number.isInteger(x.latencyMs) && x.latencyMs >= 0 && x.latencyMs <= 600000 &&
    (x.errorTag === null || typeof x.errorTag === "string") &&
    typeof x.expected === "string" && typeof x.submitted === "string";
}

// POST {kind:"quiz", items} → server recomputes the summary and deltas; {kind:"drill", entry} → session log.
export async function POST(request: Request) {
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const body = read.body as { kind?: string; items?: unknown; entry?: unknown } | null;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "body must be a JSON object" }, { status: 422 });
  }
  // Quiz results belong to the Report section; drill entries belong to Practice.
  const auth = await requireSection(request, body.kind === "quiz" ? "report" : "practice");
  if (auth instanceof NextResponse) return auth;

  try {
    if (body.kind === "quiz") {
      if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50 || !body.items.every(validItem)) {
        return NextResponse.json({ error: "items must be 1–50 valid quiz results" }, { status: 422 });
      }
      const previous = readAttempts(auth.userDir).at(-1) ?? null;
      const now = new Date();
      const summary = summarizeAttempt(body.items, previous, now.toISOString(), `att_${randomUUID()}`);
      appendAttempt(auth.userDir, summary);
      return NextResponse.json(summary);
    }

    if (body.kind === "drill") {
      const e = body.entry as Record<string, unknown> | undefined;
      if (typeof e !== "object" || e === null || typeof e.skill !== "string" || !SKILL_ORDER.includes(e.skill as never) || typeof e.correct !== "boolean") {
        return NextResponse.json({ error: "entry must name a valid skill and correct flag" }, { status: 422 });
      }
      if (auth.user.isDemo && !demoItemsFor("practice").includes(e.skill)) {
        return NextResponse.json({ error: "Available after you sign up to the app", section: "practice" }, { status: 403 });
      }
      // Demo practice cap: drills recorded in the rolling window; the check runs before anything is written.
      if (auth.user.isDemo && countSessionLogsSince(auth.userDir, new Date(Date.now() - DEMO_PRACTICE_WINDOW_MS).toISOString()) >= DEMO_PRACTICE_LIMIT) {
        return NextResponse.json({ error: DEMO_PRACTICE_LIMIT_TEXT, limit: DEMO_PRACTICE_LIMIT }, { status: 429 });
      }
      // Copy only known fields; never persist whatever else the client sent.
      appendSessionLog(auth.userDir, {
        skill: e.skill as SkillId, correct: e.correct, errorTag: e.errorTag as string | null | undefined,
        latencyMs: e.latencyMs as number | undefined, hintsUsed: e.hintsUsed as number | undefined, at: new Date().toISOString(),
      });
      return NextResponse.json({ ok: true });
    }
  } catch (err) {
    if (err instanceof StateFileError) return UNREADABLE();
    if (err instanceof StoreValidationError) return NextResponse.json({ error: err.message }, { status: 422 });
    throw err;
  }

  return NextResponse.json({ error: "kind must be quiz or drill" }, { status: 422 });
}
