import { closeSync, openSync, readFileSync, readSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseFrontmatter } from "./frontmatter.ts";
import { isUlid } from "./ids.ts";
import type { ItemMeta } from "./items.ts";
import type { Library } from "./library.ts";
import { cellsOnLine, codeOf, passageText } from "./text-map.ts";

/** Keep a fenced example together, including comments and blank lines. The same scanner that
 *  renders it marks only real opening and closing fences, even when the preview ends mid-block. */
function* openingBlocks(md: string) {
  // Ordinary prose only needs Markdown parsing as far as the first useful paragraph.
  const code = md.includes("```") || md.includes("~~~") ? codeOf(md) : undefined;
  let start = 0, fenced = false, underline = 0;
  function* blocksTo(limit: number) {
    let from = start;
    // A dash can be a heading underline, a divider or an empty list item. Parse once
    // through the last candidate in this block, never a growing prefix for each dash.
    if (underline > start) {
      const { fromMarkdown } = require("mdast-util-from-markdown") as typeof import("mdast-util-from-markdown");
      for (const node of fromMarkdown(md.slice(start, underline)).children) {
        const breaks = node.type === "list" ? node.children.filter((item) => !item.children.length)
          : node.type === "heading" || node.type === "thematicBreak" ? [node] : [];
        for (const part of breaks) {
          const before = start + part.position!.start.offset!;
          if (before > from) yield md.slice(from, before);
          from = start + part.position!.end.offset! + 1;
        }
      }
    }
    if (from < limit) yield md.slice(from, limit);
  }
  for (const m of md.matchAll(/^.*$/gm)) {
    const end = m.index + m[0].length;
    if (code?.subarray(m.index, end).includes(2)) {
      fenced = !fenced;
      const boundary = fenced ? m.index : end + 1;
      if (boundary > start) yield* blocksTo(boundary);
      start = boundary;
    } else if (!fenced && /^(?:[ \t]*$| {0,3}#{1,6}[ \t])/.test(m[0])) {
      if (m.index > start) yield* blocksTo(m.index);
      start = end + 1;
    } else if (!fenced && /^ {0,3}(?:-+|=+)[ \t]*$/.test(m[0]) && m.index > start) {
      underline = end;
    }
  }
  if (start < md.length) yield* blocksTo(md.length);
}

const cut = (text: string) => {
  const chars = Array.from(text);
  // Never through a formula: half its TeX draws nothing.
  return chars.length <= 360 ? text : chars.slice(0, 360).join("").replace(/\u0002[^\u0003]*$/, "") + "…";
};

/** The paragraph the first match of a search's line (`snippet`, its matches in brackets) is in, as it reads; a heading
 *  brings the paragraph under it. A match far into a long one starts at its sentence, or at the line, so it is in the
 *  few lines shown. Its formulas are marked for the app to draw (`FORMULA`). */
function passageNear(body: string, snippet: string): string {
  const words = (s: string) => s.split(/[\s[\]…]+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|\\]/g, "\\$&") + "[\\s[\\]…]*").join("");
  const mark = Math.max(0, snippet.search(/\[(?!\^)/));
  const line = body.match(new RegExp(`(${words(snippet.slice(0, mark))})${words(snippet.slice(mark)) || "$^"}`, "u"));
  if (!line) return "";
  const at = line.index! + line[1]!.length;
  const start = body.lastIndexOf("\n\n", at) + 1;
  const endOf = (from: number) => (body.indexOf("\n\n", from) + 1 || body.length + 1) - 1;
  const end = /^\s*#/.test(body.slice(start, at)) ? endOf(endOf(at) + 2) : endOf(at);
  const sentence = Math.max(start, body.lastIndexOf(". ", at) + 2);
  let from = at - start <= 100 ? start : at - sentence <= 100 ? sentence : Math.max(start, line.index!);
  // Inside a formula: from its end.
  if (body.slice(start, from).split("$$").length % 2 === 0) from = body.indexOf("$$", from) + 2;
  const near = body.slice(from, end).replace(/^\s*#+\s/, "");
  const text = passageText(/^\s*\|/.test(body.slice(start, end)) ? cellsOnLine(near) : near, true);
  return text && cut(from > start ? "…" + text : text);
}

/** The path from a list row already names the right copy, even in a renamed folder. Previewing it
 *  needn't walk the library, refresh its index, anchor highlights or read the rest of a long book.
 *  `near`, a search's line in the source: the passage that line is from. */
export function sourceExcerpt(lib: Library, path: string, near?: string) {
  if (!/^items\/[^./][^/]*\/[^./][^/]*\/doc\.md$/.test(path)) return;
  try {
    const file = join(realpathSync(lib.root), path);
    if (realpathSync(file) !== file || !statSync(file).isFile()) return;
    if (near) {
      const { data, body } = parseFrontmatter<ItemMeta>(readFileSync(file, "utf8"));
      const text = isUlid(data.id) && !data.preview && !data.archived_at && passageNear(body.normalize("NFC"), near); // as the index, and so its line, holds it
      if (text) return { id: data.id, text };
    }
    const bytes = new Uint8Array(32 * 1024);
    const fd = openSync(file, "r");
    let count: number;
    try {
      count = readSync(fd, bytes, 0, bytes.length, 0);
    } finally {
      closeSync(fd);
    }
    const { data, body } = parseFrontmatter<ItemMeta>(new TextDecoder().decode(bytes.subarray(0, count), { stream: count === bytes.length }));
    if (!isUlid(data.id) || data.preview || data.archived_at) return;
    for (const block of openingBlocks(body.slice(0, 8192))) {
      const text = passageText(block, true);
      if (!text) continue;
      return { id: data.id, text: cut(text) };
    }
  } catch {
    // A source may be moving, unavailable on this device or have a header longer than the preview.
  }
}
