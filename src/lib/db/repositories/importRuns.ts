// Import bookkeeping: a source file with the same content hash is not imported twice.
import type { Db } from "../connection";

export function hasImportRun(db: Db, sourceFile: string, sha256: string): boolean {
  return db.prepare("SELECT 1 AS ok FROM import_runs WHERE source_file = ? AND source_sha256 = ?").get(sourceFile, sha256) !== undefined;
}

export function recordImportRun(db: Db, sourceFile: string, sha256: string, importedAt: string, rowCounts: Record<string, number>): void {
  db.prepare("INSERT INTO import_runs (source_file, source_sha256, imported_at, row_counts) VALUES (?, ?, ?, ?)")
    .run(sourceFile, sha256, importedAt, JSON.stringify(rowCounts));
}
