import fs from "node:fs";
import path from "node:path";

// Thrown when a state file exists but is not valid JSON. Routes map it to 500 and never overwrite the file.
export class StateFileError extends Error {
  constructor(public readonly file: string) {
    super(`state file unreadable: ${path.basename(file)}`);
    this.name = "StateFileError";
  }
}

// Atomic write: exclusive temp file in the same directory, fsync, then rename over the target.
// A crash mid-write leaves the previous file intact (rename is atomic on the same filesystem).
export function writeJsonAtomic(file: string, data: unknown): void {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`);
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
    const fd = fs.openSync(tmp, "r");
    try {
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, file);
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch { /* temp file may not exist yet */ }
    throw err;
  }
}

export function readJson<T>(file: string): T | null {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new StateFileError(file);
  }
}
