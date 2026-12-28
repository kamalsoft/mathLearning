// Server-only: the global learning path. JSON mode reads/writes data/path.json (missing = DEFAULT_PATH); SQLite mode uses learning_path.
import { PATH_FILE } from "./apiPaths";
import { readJson, StateFileError, writeJsonAtomic } from "./atomicJson";
import { DEFAULT_PATH, validatePath, type PathConfig } from "./path";
import { getDb, sqliteStore } from "./db/connection";
import { getPath, savePath } from "./db/repositories/rulesPath";

// Invalid JSON file throws StateFileError.
export function loadPath(file: string = PATH_FILE): PathConfig {
  if (sqliteStore()) return getPath(getDb()) ?? DEFAULT_PATH;
  const raw = readJson<unknown>(file);
  if (raw === null) return DEFAULT_PATH;
  const result = validatePath(raw);
  if (!result.ok) throw new StateFileError(file);
  return result.value;
}

// The caller has validated the path with validatePath.
export function storePath(path: PathConfig, file: string = PATH_FILE): void {
  if (sqliteStore()) return savePath(getDb(), path);
  writeJsonAtomic(file, path);
}
