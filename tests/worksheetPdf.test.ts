import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildWorksheetPdf, pdfSafe } from "@/lib/worksheetPdf";
import { buildWorksheet } from "@/lib/worksheet";
import { SKILL_ORDER } from "@/lib/skills";

const dec = new TextDecoder();

describe("buildWorksheetPdf", () => {
  it("produces a PDF with at least one page", async () => {
    const ws = buildWorksheet({ skills: ["x2", "ut_2x2"], count: 5, seed: 3 });
    const bytes = await buildWorksheetPdf(ws, false);
    expect(dec.decode(bytes.slice(0, 4))).toBe("%PDF");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
  });

  it("adds an answer key page only when requested", async () => {
    const ws = buildWorksheet({ skills: ["x2"], count: 3, seed: 3 });
    const plain = await PDFDocument.load(await buildWorksheetPdf(ws, false));
    const keyed = await PDFDocument.load(await buildWorksheetPdf(ws, true));
    expect(keyed.getPageCount()).toBeGreaterThan(plain.getPageCount());
  });

  it("paginates a 60-item worksheet and still loads", async () => {
    const ws = buildWorksheet({ skills: SKILL_ORDER, count: 60, seed: 11 });
    const doc = await PDFDocument.load(await buildWorksheetPdf(ws, true));
    expect(doc.getPageCount()).toBeGreaterThan(2);
  });

  it("maps the minus sign to a WinAnsi-safe character", () => {
    expect(pdfSafe("10000 − 37")).toBe("10000 - 37");
  });
});
