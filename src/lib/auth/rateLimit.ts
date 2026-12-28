// Sign-in limiter: 5 failed attempts per email per 15 minutes. JSON mode keeps it in memory (resets on restart).
// With MMA_STORE=sqlite the failures live in the rate_limits table, so the limit survives a restart.
import { getDb, sqliteStore } from "../db/connection";
import * as repo from "../db/repositories/rateLimits";
// shortcut: Map is not bounded, entries only drop when their email is tried again; move to a shared store for multi-instance deploys.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const failures = new Map<string, number[]>();

function recent(email: string, now: number): number[] {
  const kept = (failures.get(email) ?? []).filter((t) => now - t < WINDOW_MS);
  if (kept.length > 0) failures.set(email, kept);
  else failures.delete(email);
  return kept;
}

export function isRateLimited(email: string, now = Date.now()): boolean {
  if (sqliteStore()) return repo.countFailures(getDb(), email, now - WINDOW_MS) >= MAX_FAILURES;
  return recent(email, now).length >= MAX_FAILURES;
}

export function recordFailure(email: string, now = Date.now()): void {
  if (sqliteStore()) return repo.insertFailure(getDb(), email, now);
  failures.set(email, [...recent(email, now), now]);
}

export function clearFailures(email: string): void {
  if (sqliteStore()) return repo.clearFailures(getDb(), email);
  failures.delete(email);
}
