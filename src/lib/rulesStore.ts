// Server-only: the global admin rules. JSON mode reads/writes data/rules.json (missing = DEFAULT_RULES); SQLite mode uses the rules table.
import { RULES_FILE } from "./apiPaths";
import { readJson, writeJsonAtomic } from "./atomicJson";
import { DEFAULT_RULES, validateRules, type RulesConfig } from "./rules";
import { getDb, sqliteStore } from "./db/connection";
import { getRules, saveRules } from "./db/repositories/rulesPath";

// Corrupt or invalid file throws.
export function loadRules(file: string = RULES_FILE): RulesConfig {
  if (sqliteStore()) return getRules(getDb()) ?? DEFAULT_RULES;
  const raw = readJson<unknown>(file);
  return raw === null ? DEFAULT_RULES : validateRules(raw);
}

// The caller has validated the object with validateRules.
export function storeRules(rules: RulesConfig, actorId: string, file: string = RULES_FILE): void {
  if (sqliteStore()) return saveRules(getDb(), rules, actorId, new Date().toISOString());
  writeJsonAtomic(file, rules);
}
