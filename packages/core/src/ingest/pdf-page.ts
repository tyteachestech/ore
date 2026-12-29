import { escapeMarkdown, lineBreakSpace, raised } from "./check.ts";

// A PDF drawn as a web page by pdf2htmlEX (the Deep Learning book's chapters): each line is its own box, placed and
// sized by classes, so a reader gave every line a paragraph and no heading, under the page's address as its title. Its
// boxes say what a PDF's do, where each line sits and how large it is, and are read the same way.

interface Line { left: number; bottom: number; size: number; text: string }

/** The page's text as its PDF reads, its largest first line the title; none for any other page. */
export function pdfPage(document: Document, html: string): { title?: string; markdown: string } | undefined {
  if (!/<meta\b[^>]*\bpdf2htmlEX/i.test(html)) return undefined;
  // The screen's own rule for a class comes first; print's, in points, repeats it further on.
  const css = new Map<string, number>();
  for (const [, name, value] of html.matchAll(/\.((?:x|y|fs)[0-9a-f]+)\{(?:left|bottom|font-size):(-?[\d.]+)px/g)) if (!css.has(name!)) css.set(name!, Number(value));
  const sheets = Array.from(document.querySelectorAll(".pf"));
  const pages = sheets.map((page) => {
    const lines: Line[] = [];
    for (const t of Array.from(page.querySelectorAll(".t"))) {
      const at = (kind: RegExp) => css.get(Array.from(t.classList).find((c) => kind.test(c)) ?? "") ?? 0;
      const text = (t.textContent ?? "").replace(/\s+/g, " ");
      const line = { left: at(/^x[0-9a-f]+$/), bottom: at(/^y[0-9a-f]+$/), size: at(/^fs[0-9a-f]+$/), text };
      const last = lines.at(-1);
      // A change of face starts a new box on the same line.
      const small = last && line.left > last.left && line.size < last.size * 0.85 && Math.abs(last.bottom - line.bottom) < 10;
      // A power or an index, set small above or below its line.
      if (small && Math.abs(last.bottom - line.bottom) >= 2 && text.trim()) {
        const kind = line.bottom > last.bottom ? "sup" : "sub";
        last.text = `${last.text.trimEnd()}${raised(kind, text.trim()) ?? (kind === "sup" ? "^" : "_") + text.trim()}`;
      }
      else if (last && Math.abs(last.bottom - line.bottom) < 2 && line.left > last.left) last.text += `${/\s$/.test(last.text) || /^[\s.,;:)\]’”]/.test(text) ? "" : " "}${text}`;
      else if (text.trim()) lines.push(line);
    }
    return lines;
  });
  const all = pages.flat();
  if (all.length < 20) return undefined;
  const most = (key: (l: Line) => number) => {
    const n = new Map<number, number>();
    for (const l of all) n.set(key(l), (n.get(key(l)) ?? 0) + l.text.length);
    return [...n].sort((a, b) => b[1] - a[1])[0]![0];
  };
  const body = most((l) => l.size);
  const margin = most((l) => Math.round(l.left / 4) * 4);
  const steps = pages.flatMap((p) => p.slice(1).map((l, i) => Math.round(p[i]!.bottom - l.bottom))).filter((n) => n > 0).sort((a, b) => a - b);
  const step = steps[Math.floor(steps.length / 2)] ?? 16;
  // A line at the top or foot of the pages, the same but for its number, is their running head or number.
  const bare = (s: string) => s.replace(/\d+/g, "#").trim();
  const ends = new Map<string, number>();
  for (const p of pages) for (const l of new Set([p[0], p.at(-1)])) if (l) ends.set(bare(l.text), (ends.get(bare(l.text)) ?? 0) + 1);
  const out: string[] = [];
  let title: string | undefined;
  let before: (Line & { head: boolean }) | undefined;
  for (const [n, p] of pages.entries()) {
    // What a page draws is one picture as large as it is, laid behind its words: a figure can't be cut out of it, so
    // its place says so.
    const drawn = !!sheets[n]!.querySelector("img.bi");
    let read = false;
    for (const [i, l] of p.entries()) {
      if ((i === 0 || i === p.length - 1) && ((ends.get(bare(l.text)) ?? 0) > 1 || /^\s*\d+\s*$/.test(l.text))) continue;
      const text = escapeMarkdown(l.text.trim());
      read = true;
      if (drawn && /^Fig(?:ure|\.)\s*[\dA-Z][\d.]*\s*:/.test(l.text)) {
        out.push("[missing figure: it is in the original]");
        before = undefined;
      }
      const head = l.size > body * 1.1 && /^[\p{L}\p{N}].*\p{L}{3}/u.test(text) && text.length < 120;
      const gap = before && i ? before.bottom - l.bottom : step;
      if (head) {
        if (before?.head && before.size === l.size && gap < l.size) out[out.length - 1] += ` ${text}`;
        else out.push(`${l.size > body * 1.5 ? "##" : "###"} ${text}`);
        if (!title && l.size > body * 1.5 && !/^chapter\s+\w+$/i.test(text)) title = l.text.trim();
      } else if (before && !before.head && gap < step * 1.6 && !(l.left > margin + 8 && before.left <= margin + 8)) {
        const last = out.length - 1;
        // A word broken over the line's end is one word again.
        out[last] = /\p{Ll}-$/u.test(out[last]!) && /^\p{Ll}/u.test(text) ? out[last]!.slice(0, -1) + text : out[last]! + lineBreakSpace(out[last]!, text) + text;
      } else out.push(text);
      before = { ...l, head };
    }
    if (drawn && !read) {
      out.push(`[missing figure: page ${n + 1} is a picture, in the original]`);
      before = undefined;
    }
  }
  return { title, markdown: `${out.join("\n\n")}\n` };
}
