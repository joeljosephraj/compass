"use client";

/** Pull plain text out of a PDF, PowerPoint, Word or text file, entirely on the device. */
export async function extractText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return pdfText(file);
  if (name.endsWith(".pptx")) return officeText(file, /^ppt\/slides\/slide(\d+)\.xml$/, "a:t", "Slide");
  if (name.endsWith(".docx")) return officeText(file, /^word\/document\.xml$/, "w:t");
  if (name.endsWith(".txt") || name.endsWith(".md") || file.type.startsWith("text/")) return file.text();
  throw new Error("Use PDF, PowerPoint (.pptx), Word (.docx) or text files. Old .ppt/.doc files need saving as the new format first.");
}

async function pdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : ""))
      .join("")
      .replace(/[ \t]+/g, " ")
      .trim();
    if (text) pages.push(`[Page ${i}]\n${text}`);
  }
  await task.destroy();
  return pages.join("\n\n");
}

async function officeText(file: File, pattern: RegExp, tag: string, label?: string): Promise<string> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parts = Object.keys(zip.files)
    .map((p) => ({ p, m: p.match(pattern) }))
    .filter((x) => x.m)
    .sort((a, b) => Number(a.m![1] ?? 0) - Number(b.m![1] ?? 0));
  const out: string[] = [];
  for (const { p, m } of parts) {
    const xml = await zip.file(p)!.async("string");
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    // Group runs by paragraph so sentences don't get glued together.
    const paras = Array.from(doc.getElementsByTagName(tag.split(":")[0] + ":p"));
    const text = (paras.length ? paras : [doc.documentElement])
      .map((para) => Array.from(para.getElementsByTagName(tag)).map((t) => t.textContent ?? "").join(""))
      .filter((t) => t.trim())
      .join("\n");
    if (text.trim()) out.push(label ? `[${label} ${m![1]}]\n${text}` : text);
  }
  return out.join("\n\n");
}

/** Split text into overlapping chunks for question answering. */
export function chunk(text: string, size = 1800): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size - 200) out.push(text.slice(i, i + size));
  return out;
}

const STOP = new Set("the a an and or of to in on for is are was were be by with as at from that this it what how why when which who explain does do i me my about".split(" "));

/** Rank chunks by how many of the question's words they contain. Cheap, and good enough to find the right slides. */
export function topChunks(question: string, docs: { name: string; text: string }[], k = 6): { doc: string; text: string }[] {
  const terms = question
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
  if (!terms.length) return [];
  const scored: { doc: string; text: string; score: number }[] = [];
  for (const d of docs) {
    for (const c of chunk(d.text)) {
      const lc = c.toLowerCase();
      let score = 0;
      for (const t of terms) {
        const hits = lc.split(t).length - 1;
        if (hits) score += 1 + Math.log(hits);
      }
      if (score > 0) scored.push({ doc: d.name, text: c, score });
    }
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map(({ doc, text }) => ({ doc, text }));
}
