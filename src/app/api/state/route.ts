import { NextResponse } from "next/server";
import type { LearnerState } from "@/core/types";
import { StateFileError } from "@/lib/atomicJson";
import { migrateState } from "@/lib/migrate";
import { readJsonBody, validateLearnerState } from "@/lib/validateState";
import { requireSection } from "@/lib/auth/guard";
import { canAdvance, type RulesConfig } from "@/lib/rules";
import { loadRules } from "@/lib/rulesStore";
import { orderFor, stageFor, SKILL_ORDER } from "@/lib/skills";
import { demoItemsFor } from "@/lib/demoAccessStore";
import { loadPath } from "@/lib/pathStore";
import type { PathConfig } from "@/lib/path";
import { persistLearnerState, readStoredState } from "@/lib/userDataStore";
import { StaleStateError, StoreValidationError } from "@/lib/db/errors";
import { closedSectionFor, lockedSentence } from "@/lib/sections";

export const runtime = "nodejs";

const UNREADABLE = () => NextResponse.json({ error: "state file unreadable" }, { status: 500 });

// GET migrates older files on read and writes the migrated copy back once.
export async function GET(request: Request) {
  const auth = await requireSection(request, "practice");
  if (auth instanceof NextResponse) return auth;
  let raw: unknown;
  try {
    raw = readStoredState(auth.userDir);
  } catch (err) {
    if (err instanceof StateFileError) return UNREADABLE();
    throw err;
  }
  if (!raw) return NextResponse.json({ error: "no state file" }, { status: 404 });
  const state = migrateState(raw);
  if (!state) return NextResponse.json({ error: "unknown schema" }, { status: 422 });
  if ((raw as { schemaVersion?: number }).schemaVersion !== 2) persistLearnerState(auth.userDir, state);
  return NextResponse.json(state);
}

// Last write wins by updatedAt: a PUT older than the stored copy is rejected with 409 so a late request cannot roll progress back.
export async function PUT(request: Request) {
  const auth = await requireSection(request, "practice");
  if (auth instanceof NextResponse) return auth;
  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
  const problem = validateLearnerState(read.body);
  if (problem) return NextResponse.json({ error: problem }, { status: 422 });
  const incoming = read.body as LearnerState;

  let stored: LearnerState | null;
  try {
    stored = readStoredState(auth.userDir) as LearnerState | null;
  } catch (err) {
    if (err instanceof StateFileError) return UNREADABLE();
    throw err;
  }
  if (stored && Date.parse(incoming.updatedAt) < Date.parse(stored.updatedAt)) {
    return NextResponse.json({ error: "stale write: server has a newer state" }, { status: 409 });
  }
  // Sections are server-owned: a save can never add an admin override, and the stored Foundations record is kept as it is.
  const storedSections = stored?.sections;
  const storedOverrides = storedSections?.overrides ?? [];
  if ((incoming.sections?.overrides ?? []).some((o) => !storedOverrides.some((s) => s.section === o.section && s.at === o.at))) {
    return NextResponse.json({ error: "Section overrides are set by an admin, not by a save" }, { status: 422 });
  }
  incoming.sections = storedSections;

  // Demo visitors may change progress only for the skills the admin ticked.
  if (auth.user.isDemo) {
    const allowed = demoItemsFor("practice");
    const touched = SKILL_ORDER.filter((s) => JSON.stringify(incoming.skills?.[s] ?? null) !== JSON.stringify(stored?.skills?.[s] ?? null));
    if (touched.some((s) => !allowed.includes(s))) {
      return NextResponse.json({ error: "Available after you sign up to the app", section: "practice" }, { status: 403 });
    }
  }

  // Strict gate: every newly unlocked skill must have its predecessor pass the admin rules.
  let rules: RulesConfig;
  let path: PathConfig;
  try {
    rules = loadRules();
  } catch {
    return NextResponse.json({ error: "rules file unreadable" }, { status: 500 });
  }
  try {
    path = loadPath();
  } catch {
    return NextResponse.json({ error: "path file unreadable" }, { status: 500 });
  }
  const before = new Set(stored?.unlocked ?? ["x2"]);
  // Section gate (not for demo): a skill that is unlocked or practised in a closed section is refused.
  if (!auth.user.isDemo) {
    const ctx = { ...incoming, sections: storedSections };
    const order = orderFor(path);
    for (const skill of order) {
      const newlyUnlocked = incoming.unlocked.includes(skill) && !before.has(skill);
      const practised = (incoming.skills?.[skill]?.attempts ?? 0) > (stored?.skills?.[skill]?.attempts ?? 0);
      if (!newlyUnlocked && !practised) continue;
      const k = closedSectionFor(ctx, skill, rules, path);
      if (k !== null) {
        const reason = lockedSentence(k);
        return NextResponse.json({ error: `Locked: ${reason}`, reasons: [reason] }, { status: 422 });
      }
    }
  }
  // Mastery gate (not for demo): the demo is never gated by the sequence; the admin's ticked skills (above) still apply.
  for (const skill of auth.user.isDemo ? [] : incoming.unlocked.filter((s) => !before.has(s))) {
    const order = orderFor(path);
    const prev = order[order.indexOf(skill) - 1];
    if (!prev) continue;
    const gate = canAdvance({ ...incoming, unlocked: [prev] }, stageFor(prev, path), rules, path);
    if (!gate.allowed) return NextResponse.json({ error: `Locked: ${gate.reasons.join("; ")}`, reasons: gate.reasons }, { status: 422 });
  }
  try {
    persistLearnerState(auth.userDir, incoming);
  } catch (err) {
    if (err instanceof StaleStateError) return NextResponse.json({ error: err.message }, { status: 409 });
    if (err instanceof StoreValidationError) return NextResponse.json({ error: err.message }, { status: 422 });
    throw err;
  }
  return NextResponse.json({ ok: true });
}
