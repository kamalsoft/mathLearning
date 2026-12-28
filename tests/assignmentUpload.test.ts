import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { AssignmentError } from "@/lib/assignmentTypes";
import { displayName, MAX_UPLOAD_BYTES, saveUpload, uploadPath } from "@/lib/assignmentUpload";
import { UPLOADS_DIR } from "@/lib/apiPaths";

// Upload tests write to a throwaway directory, never to the real data/uploads folder.
vi.mock("@/lib/apiPaths", async () => {
  const os = await import("node:os");
  const p = await import("node:path");
  const f = await import("node:fs");
  const dir = f.mkdtempSync(p.join(os.tmpdir(), "assignment-upload-test-"));
  return { DATA_DIR: dir, UPLOADS_DIR: p.join(dir, "uploads") };
});

const thrown = (fn: () => unknown): unknown => { try { fn(); } catch (e) { return e; } return undefined; };

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PDF = Buffer.from("%PDF-1.4\n%%EOF");

beforeEach(() => {
  fs.rmSync(UPLOADS_DIR, { recursive: true, force: true });
});

describe("saveUpload", () => {
  it("stores a valid PNG under a random name and returns the record", () => {
    const rec = saveUpload(PNG, "image/png", "homework.png");
    expect(rec.file).toMatch(/^[0-9a-f-]{36}\.png$/);
    expect(rec).toMatchObject({ mime: "image/png", bytes: PNG.length, originalName: "homework.png" });
    expect(fs.readFileSync(path.join(UPLOADS_DIR, rec.file))).toEqual(PNG);
  });

  it("accepts JPEG and PDF with matching magic bytes", () => {
    expect(saveUpload(JPEG, "image/jpeg", "a.jpg").file.endsWith(".jpg")).toBe(true);
    expect(saveUpload(PDF, "application/pdf", "a.pdf").file.endsWith(".pdf")).toBe(true);
  });

  it("rejects magic bytes that do not match the declared type", () => {
    expect(() => saveUpload(PNG, "image/jpeg", "x.jpg")).toThrow(AssignmentError);
    expect(() => saveUpload(JPEG, "application/pdf", "x.pdf")).toThrow(AssignmentError);
    expect(thrown(() => saveUpload(Buffer.from("hello"), "application/pdf", "x.pdf"))).toMatchObject({ status: 422 });
  });

  it("rejects unsupported MIME types", () => {
    expect(thrown(() => saveUpload(Buffer.from("text"), "text/plain", "x.txt"))).toMatchObject({ status: 422 });
  });

  it("rejects files over 5 MB with 413", () => {
    const big = Buffer.concat([PDF, Buffer.alloc(MAX_UPLOAD_BYTES + 1 - PDF.length)]);
    expect(thrown(() => saveUpload(big, "application/pdf", "big.pdf"))).toMatchObject({ status: 413 });
    expect(fs.existsSync(UPLOADS_DIR) ? fs.readdirSync(UPLOADS_DIR) : []).toEqual([]);
  });

  it("accepts a file exactly at the 5 MB cap", () => {
    const edge = Buffer.concat([PDF, Buffer.alloc(MAX_UPLOAD_BYTES - PDF.length)]);
    expect(saveUpload(edge, "application/pdf", "edge.pdf").bytes).toBe(MAX_UPLOAD_BYTES);
  });
});

describe("displayName and uploadPath", () => {
  it("drops any directory part from the client name", () => {
    expect(displayName("../../etc/passwd")).toBe("passwd");
    expect(displayName("C:\\Users\\kid\\scan.png")).toBe("scan.png");
  });

  it("caps the display name at 120 characters", () => {
    expect(displayName("a".repeat(200)).length).toBe(120);
  });

  it("resolves only server-generated file names", () => {
    expect(uploadPath("../secret.png")).toBeNull();
    expect(uploadPath("not-a-uuid.png")).toBeNull();
    expect(uploadPath("123e4567-e89b-42d3-a456-426614174000.png")).toBe(path.join(UPLOADS_DIR, "123e4567-e89b-42d3-a456-426614174000.png"));
  });
});
