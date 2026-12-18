import * as pdfjs from "pdfjs-dist/build/pdf";
import { WorkerMessageHandler } from "pdfjs-dist/build/pdf.worker.min";

(globalThis as unknown as { pdfjsWorker: unknown }).pdfjsWorker = { WorkerMessageHandler };

interface Part {
    x: number;
    s: string;
    w: number;
    i: number;
}

export async function pdfToText(data: Uint8Array): Promise<string> {
    const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
    const pages: { y: number; parts: Part[] }[][] = [];
    for (let n = 1; n <= doc.numPages; n++) {
        const tc = await (await doc.getPage(n)).getTextContent();
        const rows: { y: number; parts: Part[] }[] = [];
        (tc.items as { str: string; transform: number[]; width: number }[]).forEach((it, i) => {
            if (!it.str.trim()) return;
            const [x, y] = [it.transform[4], it.transform[5]];
            let row = rows.find((r) => Math.abs(r.y - y) < 2.5);
            if (!row) rows.push((row = { y, parts: [] }));
            row.parts.push({ x, s: it.str.trim(), w: it.width, i });
        });
        rows.sort((a, b) => b.y - a.y);
        rows.forEach((r) => r.parts.sort((a, b) => (Math.abs(a.x - b.x) < 1 ? a.i - b.i : a.x - b.x)));
        pages.push(rows);
    }
    const parts = pages.flat().flatMap((r) => r.parts);
    const cw = parts.reduce((a, q) => a + (q.w || 0), 0) / parts.reduce((a, q) => a + q.s.length, 0) || 5;
    const left = Math.min(...parts.map((q) => q.x));
    return pages
        .map((rows) =>
            rows
                .flatMap((r) => {
                    const lines: string[] = [];
                    let pending = r.parts;
                    while (pending.length) {
                        let line = "";
                        let end: number | null = null;
                        let start = 0;
                        const rest: Part[] = [];
                        for (const q of pending) {
                            if (end != null && q.x < end - 1 && q.x - start < cw * 2) {
                                rest.push(q);
                                continue;
                            }
                            const col = Math.round((q.x - left) / cw);
                            const min = end == null ? 0 : q.x - end > cw * 1.5 || q.x < end - 1 ? 2 : 1;
                            line += " ".repeat(Math.max(min, col - line.length)) + q.s;
                            end = q.x + (q.w || q.s.length * cw);
                            start = q.x;
                        }
                        lines.push(line);
                        pending = rest;
                    }
                    return lines;
                })
                .join("\n"),
        )
        .join("\n\f");
}

export const openPdf = (data: Uint8Array) => pdfjs.getDocument({ data, isEvalSupported: false }).promise;
