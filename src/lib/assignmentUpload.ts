// Upload storage for submitted work. Files get server-generated names; the client name is only a display name.
// Accepts JPEG, PNG and PDF up to 5 MB, and checks the magic bytes against the declared type.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { UPLOADS_DIR } from "./apiPaths";
import { AssignmentError, type UploadMime, type UploadRecord } from "./assignmentTypes";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const DISPLAY_NAME_MAX = 120;

const RULES: Record<UploadMime, { ext: string; magic: (b: Buffer) => boolean }> = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) },
  "application/pdf": { ext: "pdf", magic: (b) => b.subarray(0, 4).toString("latin1") === "%PDF" },
};

const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|pdf)$/;

export function isUploadFileName(file: string): boolean {
  return FILE_NAME.test(file);
}

// Absolute path for a stored file name, or null if the name is not one we generated.
export function uploadPath(file: string): string | null {
  return isUploadFileName(file) ? path.join(UPLOADS_DIR, file) : null;
}

// Strips any directory part and control characters, then caps the length.
export function displayName(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return base.slice(0, DISPLAY_NAME_MAX) || "upload";
}

export function saveUpload(buffer: Buffer, mime: string, originalName: string): UploadRecord {
  if (!Object.hasOwn(RULES, mime)) throw new AssignmentError("file type must be JPEG, PNG or PDF", 422);
  const rule = RULES[mime as UploadMime];
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) throw new AssignmentError("file must be 1 byte to 5 MB", 413);
  if (!rule.magic(buffer)) throw new AssignmentError("file content does not match its type", 422);
  const file = `${randomUUID()}.${rule.ext}`;
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOADS_DIR, file), buffer, { flag: "wx" });
  return { file, mime: mime as UploadMime, bytes: buffer.length, originalName: displayName(originalName) };
}

// Removes a stored upload. Used when a submission is rejected or dropped by the history cap.
export function removeUpload(file: string): void {
  const p = uploadPath(file);
  if (p) fs.rmSync(p, { force: true });
}
