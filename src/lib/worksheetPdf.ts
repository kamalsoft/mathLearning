import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
// Only the fields the PDF prints. The answer is optional so a learner sheet can omit it entirely.
export interface PdfWorksheet { title: string; seed: number; items: { n: number; prompt: string; answer?: string }[] }

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 50;
const LINE = 20;
const PROMPT_SIZE = 13;

// Standard PDF fonts only encode WinAnsi; map the few symbols prompts use that fall outside it.
export function pdfSafe(text: string): string {
  return text.replace(/−/g, "-").replace(/[^\x00-\xFF]/g, "?");
}

// Greedy word wrap by measured width, so long prompts break before the right margin.
export function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of pdfSafe(text).split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      out.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) out.push(line);
  return out.length ? out : [""];
}

export async function buildWorksheetPdf(ws: PdfWorksheet, includeAnswerKey: boolean): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const width = A4[0] - MARGIN * 2;

  let page: PDFPage = doc.addPage(A4);
  let y = A4[1] - MARGIN;
  const newPage = () => { page = doc.addPage(A4); y = A4[1] - MARGIN; };
  const ensure = (h: number) => { if (y - h < MARGIN) newPage(); };

  page.drawText(pdfSafe(ws.title), { x: MARGIN, y, size: 18, font: sans, color: rgb(0, 0, 0) });
  y -= 28;
  page.drawText("Name:", { x: MARGIN, y, size: 11, font: sans });
  page.drawLine({ start: { x: MARGIN + 45, y: y - 2 }, end: { x: MARGIN + width, y: y - 2 }, thickness: 0.7, color: rgb(0, 0, 0) });
  y -= LINE * 2;

  for (const item of ws.items) {
    const lines = wrapLines(item.prompt, mono, PROMPT_SIZE, width - 30);
    ensure(lines.length * LINE + LINE * 2 + 10);
    lines.forEach((ln, i) => {
      if (i === 0) page.drawText(`${item.n}.`, { x: MARGIN, y, size: 11, font: sans });
      page.drawText(ln, { x: MARGIN + 30, y, size: PROMPT_SIZE, font: mono });
      y -= LINE;
    });
    page.drawText("Answer:", { x: MARGIN + 30, y, size: 10, font: sans });
    page.drawLine({ start: { x: MARGIN + 85, y: y - 2 }, end: { x: MARGIN + 300, y: y - 2 }, thickness: 0.5, color: rgb(0, 0, 0) });
    y -= LINE + 8;
  }

  if (includeAnswerKey) {
    newPage();
    page.drawText("Answer key", { x: MARGIN, y, size: 18, font: sans });
    y -= 30;
    for (const item of ws.items) {
      const lines = wrapLines(`${item.n}. ${item.answer ?? ""}`, mono, 11, width);
      ensure(lines.length * LINE);
      for (const ln of lines) { page.drawText(ln, { x: MARGIN, y, size: 11, font: mono }); y -= LINE; }
    }
  }

  return doc.save();
}

// Browser-only: saves the PDF through a temporary object URL.
export async function downloadWorksheetPdf(ws: PdfWorksheet, includeAnswerKey: boolean, filename = `worksheet-${ws.seed}.pdf`): Promise<void> {
  const bytes = await buildWorksheetPdf(ws, includeAnswerKey);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
