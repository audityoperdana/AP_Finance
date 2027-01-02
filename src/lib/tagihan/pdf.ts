import type { Cell, Line } from "./parse";

export type PdfResult = { ok: true; lines: Line[] } | { ok: false; why: "password" | "wrong_password" | "no_text" | "broken" };

/** Buka PDF di perangkat ini. File dan kata sandinya tidak dikirim dan tidak disimpan. */
export async function readPdf(data: ArrayBuffer, password?: string): Promise<PdfResult> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc ||= new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), password });
  try {
    const doc = await task.promise;
    const lines: Line[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 40); n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      lines.push(...toLines(content.items.flatMap((i) => ("str" in i && i.str.trim() ? [{ x: i.transform[4] as number, y: i.transform[5] as number, w: i.width, h: i.height || 8, text: i.str }] : []))));
    }
    return lines.length ? { ok: true, lines } : { ok: false, why: "no_text" };
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException") return { ok: false, why: password ? "wrong_password" : "password" };
    return { ok: false, why: "broken" };
  } finally { void task.destroy(); }
}

interface Piece { x: number; y: number; w: number; h: number; text: string }
/** Susun potongan teks menjadi baris, lalu sel yang dipisah jarak lebar. */
export function toLines(pieces: Piece[]): Line[] {
  const rows: Piece[][] = [];
  for (const p of [...pieces].sort((a, b) => b.y - a.y)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].y - p.y) <= Math.max(2, p.h * 0.35)) row.push(p); else rows.push([p]);
  }
  return rows.map((row) => {
    const cells: (Cell & { end: number })[] = [];
    for (const p of row.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1);
      const gap = last ? p.x - last.end : Infinity;
      if (last && gap < p.h * 1.2) { last.text += (gap > p.h * 0.15 && !last.text.endsWith(" ") ? " " : "") + p.text; last.end = p.x + p.w; }
      else cells.push({ x: p.x, text: p.text, end: p.x + p.w });
    }
    return cells.map(({ x, text }) => ({ x, text: text.trim() }));
  });
}
