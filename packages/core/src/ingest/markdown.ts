import TurndownService from "turndown";
import { flattenRuby, outsideCode } from "./check.ts";
import { mathmlToTex } from "./mathml.ts";

// Plain HTML → Markdown (turndown, the converter Defuddle uses), without
// Defuddle's article heuristics, which drop chapter headings and short chapters.
export const td = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", emDelimiter: "*" });
// Images show only once saved beside the source (src `assets/…`, D96); any other image is dropped.
// Ruby as its letters with their reading in brackets (an EPUB in Japanese), not spaced apart (Codex sweep 4).
td.addRule("ruby", { filter: (n) => n.nodeName === "RUBY", replacement: (_c, n) => flattenRuby((n as HTMLElement).outerHTML) });
td.addRule("text-only", { filter: (n) => /^(svg|script|style)$/i.test(n.nodeName), replacement: () => "" });
td.addRule("saved-image", {
  filter: "img",
  replacement: (_c, n) => {
    const src = (n as HTMLElement).getAttribute("src") ?? "";
    return src.startsWith("assets/") ? `![${((n as HTMLElement).getAttribute("alt") ?? "").replace(/[\[\]\n]/g, " ")}](${src})` : "";
  },
});
// MathML as TeX the reader draws, on its own lines when the book shows it as a block (deep import pass).
td.addRule("mathml", {
  filter: (n) => /^(?:\w+:)?math$/i.test(n.nodeName),
  replacement: (_c, n) => {
    const tex = mathmlToTex(n as unknown as Element);
    if (!tex) return (n as HTMLElement).textContent ?? "";
    return (n as HTMLElement).getAttribute("display") === "block" ? `\n\n$$\n${tex}\n$$\n\n` : `$$${tex}$$`;
  },
});
/** A code block whose fence is longer than any run of backticks inside it. */
export const fenced = (lang: string, text: string) => {
  const fence = "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)));
  return `${fence}${lang}\n${text}\n${fence}`;
};
// A <pre> with no <code> inside (a book's example, a page's listing) is code too: turndown fences only <pre><code>.
td.addRule("bare-pre", {
  filter: (n) => n.nodeName === "PRE" && n.firstElementChild?.nodeName !== "CODE",
  replacement: (_c, n) => `\n\n${fenced("", ((n as HTMLElement).textContent ?? "").replace(/^\n/, "").replace(/\s+$/, ""))}\n\n`,
});
/** Set on a link to another place in the same source by the reader that knows where it lands (an EPUB's
 *  own pages, F1028): the heading there, as the `#slug` the Reader follows. */
export const LINK_TO = "data-ore-to";
/** A heading's words as the Reader matches a `#` link to it. */
export const headingSlug = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
// Any other link that is not a web address has nowhere to land in doc.md: its words stay.
td.addRule("internal-link", {
  filter: (n) => n.nodeName === "A" && !/^https?:/i.test(n.getAttribute("href") ?? ""),
  replacement: (content, n) => {
    const to = (n as HTMLElement).getAttribute(LINK_TO);
    return to && content.trim() ? `[${content}](#${to})` : content;
  },
});
// Tables as GFM tables (the first row is the header), each cell's text on one line. Only the table's
// own rows and cells count: a table nested in a cell (a layout table) is that cell's text, not more rows.
const children = (el: Element, names: RegExp) => Array.from(el.children).filter((c) => names.test(c.nodeName));
/** A cell's text, with a space where its blocks (a nested table's cells, lines, list items) meet. A link keeps
 *  where it goes: a cell that is one link (a notebook's "Run in Google Colab") was its words alone. */
const cellText = (el: Element): string =>
  Array.from(el.childNodes)
    .map((n) => (n.nodeType === 3 ? n.textContent ?? "" : n.nodeName === "IMG" ? ` ${td.turndown((n as Element).outerHTML)} ` : n.nodeName === "A" && /^(?:https?:|mailto:)/i.test((n as Element).getAttribute("href") ?? "") && !(n as Element).querySelector("img") && cellText(n as Element).trim() ? `[${cellText(n as Element).replace(/\s+/g, " ").trim().replace(/([[\]])/g, "\\$1")}](${(n as Element).getAttribute("href")!.replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29")})` : n.nodeType === 1 ? (/^(td|th|tr|p|div|li|br)$/i.test(n.nodeName) ? ` ${cellText(n as Element)} ` : cellText(n as Element)) : ""))
    .join("");
td.addRule("table", {
  filter: "table",
  replacement: (_c, node) => {
    const table = node as HTMLTableElement;
    const trs = [...children(table, /^tr$/i), ...children(table, /^(thead|tbody|tfoot)$/i).flatMap((g) => children(g, /^tr$/i))];
    // Lines laid out in a table (a play's verse beside its line numbers) aren't data: a table cell holds one line,
    // so a cell of several lines makes the table its cells' text in order, each line kept (deep import pass).
    const cells = trs.flatMap((tr) => children(tr, /^(th|td)$/i));
    if (cells.some((c) => c.querySelectorAll("br").length >= 2)) return `\n\n${cells.map((c) => td.turndown(c as unknown as HTMLElement).trim()).filter(Boolean).join("\n\n")}\n\n`;
    const occupied: number[] = [];
    const rows = trs.map((tr, rowIndex) => {
      const row: string[] = [];
      let col = 0;
      for (const cell of children(tr, /^(th|td)$/i)) {
        while ((occupied[col] ?? 0) > rowIndex) row[col++] = "";
        const width = Math.min(1000, Math.max(1, Number(cell.getAttribute("colspan")) || 1));
        const rawHeight = cell.getAttribute("rowspan");
        const height = rawHeight === "0" ? trs.length - rowIndex : Math.max(1, Number(rawHeight) || 1);
        row[col] = cellText(cell).replace(/\s+/g, " ").trim().replace(/\|/g, "\\|");
        for (let offset = 0; offset < width; offset++) {
          if (offset) row[col + offset] = "";
          occupied[col + offset] = rowIndex + height;
        }
        col += width;
      }
      return row;
    });
    // Spanned cells leave rows with nothing in them.
    rows.splice(0, rows.length, ...rows.filter((r) => r.some(Boolean)));
    if (!rows.length) return "";
    const n = Math.max(...rows.map((r) => r.length));
    const line = (r: string[]) => `| ${Array.from({ length: n }, (_, i) => r[i] ?? "").join(" | ")} |`;
    return `\n\n${[line(rows[0]!), line(Array(n).fill("---")), ...rows.slice(1).map(line)].join("\n")}\n\n`;
  },
});

/** An HTML block in a Markdown file (a `<p>`, `<div>` or `<table>` on its own lines) as Markdown: the reader
 *  shows no raw HTML, so it read as if the paragraph wasn't there (Codex sweep 4). Code is left as written.
 *  `before` changes a block's HTML first (a notebook drops a button's icon). */
export function htmlBlocksToMarkdown(md: string, before: (html: string) => string = (h) => h): string {
  const BLOCK = /^ {0,3}<(p|div|section|article|aside|figure|table|ul|ol|dl|blockquote|details|h[1-6]|center)\b/i;
  const out: string[] = [];
  let fence: string | null = null;
  let chunk: string[] = [];
  const flush = () => {
    // A tool's comments above a block (a README's `<!-- prettier-ignore-start -->`) are not what it starts with.
    while (/^\s*<!--.*-->\s*$/.test(chunk[0] ?? "")) out.push(chunk.shift()!);
    const text = flattenRuby(chunk.join("\n"));
    if (chunk.length) out.push(BLOCK.test(chunk[0]!) ? td.turndown(before(text)) : text);
    chunk = [];
  };
  // A block's end left alone by the blank lines inside it.
  const CLOSED = /^ {0,3}(?:<\/(?:p|div|section|article|aside|figure|table|ul|ol|dl|blockquote|details|center)>\s*)+$/i;
  const lines = md.split("\n");
  // Whether the table begun goes on past the blank line `at`: it ends further on, with no Markdown of its own before
  // that, whose blocks (a list in a cell) would be run together.
  const goesOn = (at: number) => {
    if (!/^ {0,3}<table\b/im.test(chunk.slice(0, 5).join("\n")) || /<\/table>/i.test(chunk.join("\n"))) return false;
    const end = lines.findIndex((l, i) => i > at && /<\/table>/i.test(l));
    return end > 0 && !lines.slice(at, end).some((l) => /^\s*(?:[-*+] |\d+\. |#{1,6} |`{3}|~{3}|> |\|)|\*\*|\]\(/.test(l));
  };
  for (const [n, line] of lines.entries()) {
    const f = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (fence) {
      out.push(line);
      if (f && f[0] === fence[0] && f.length >= fence.length) fence = null;
    } else if (f) {
      flush();
      fence = f;
      out.push(line);
    } else if (!line.trim()) {
      if (goesOn(n)) continue;
      flush();
      out.push(line);
    } else if (chunk.length || !CLOSED.test(line)) chunk.push(line);
  }
  flush();
  return out.join("\n");
}

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i"))?.slice(1).find((v) => v !== undefined)?.replace(/&amp;/g, "&").replace(/&quot;/g, '"').trim() ?? "";
/** Another page set in this one (a simulation, a chart) as a link to it where it stood: the reader shows no raw HTML, so
 *  "Try toggling the green checkbox" had nothing above it. `keep` holds the link back from what reads the text next. */
export const frameLinks = (md: string, keep = (link: string) => link): string =>
  !/<iframe\b/i.test(md) ? md : outsideCode(md, (s) =>
    // One named in a sentence (`\<iframe>`) is a word; one written without its end stops at its own tag.
    s.replace(/(?<!\\)<iframe\b[^>]*\bsrc\s*=[^>]*>(?:(?<!\/>)(?:(?!<iframe\b|\n\s*\n)[\s\S])*?<\/iframe>)?/gi, (tag) => {
      const src = attr(tag, "src").replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
      const page = URL.parse(src);
      if (!page || !/^https?:$/.test(page.protocol)) return "";
      return keep(`[${attr(tag, "title").replace(/[[\]\n]/g, " ").trim() || `Interactive on ${page.hostname.replace(/^www\./, "")}`}](${src})`);
    }));

/** The pictures a Markdown file writes as HTML (a README centring its diagrams: `<p align="center"><img src="…">`) as
 *  Markdown's own, and its HTML blocks with them: the reader shows no raw HTML, so 24 of a guide's 34 diagrams were
 *  missing without a word. Code is left as written. */
export function htmlToMarkdown(md: string): string {
  const pictures: string[] = [];
  const hold = (md: string) => `ORE0PICTURE${pictures.push(md) - 1}ORE0`;
  const held = outsideCode(md, (s) =>
    s.replace(/<img\b[^>]*>/gi, (tag) => {
      const src = attr(tag, "src").replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
      return src ? hold(`![${attr(tag, "alt").replace(/[[\]\n]/g, " ")}](${src})`) : "";
    }).replace(/<picture\b[^>]*>([\s\S]*?)<\/picture>/gi, (_, inside: string) => inside.replace(/<source\b[^>]*>/gi, "").trim()),
  );
  const blocks = htmlBlocksToMarkdown(frameLinks(held, hold));
  // A linked picture outside any block.
  const linked = outsideCode(blocks, (s) => s.replace(/<a\b[^>]*>\s*(ORE0PICTURE\d+ORE0)\s*<\/a>/gi, (tag, p: string) => (/^https?:/i.test(attr(tag, "href")) ? `[${p}](${attr(tag, "href")})` : p)));
  return linked.replace(/ORE0PICTURE(\d+)ORE0/g, (_, n) => pictures[+n]!);
}

/** Rewrite rendered Markdown images, including references, without touching examples inside code. */
export function rewriteImageUrls(md: string, resolve: (url: string) => string | undefined): string {
  const { fromMarkdown } = require("mdast-util-from-markdown") as typeof import("mdast-util-from-markdown");
  type Node = { type: string; url?: string; identifier?: string; alt?: string | null; title?: string | null; children?: Node[]; position?: { start: { offset?: number }; end: { offset?: number } } };
  const nodes: Node[] = [];
  const walk = (node: Node) => { nodes.push(node); node.children?.forEach(walk); };
  walk(fromMarkdown(md));
  const defs = new Map<string, Node>();
  for (const node of nodes) if (node.type === "definition" && !defs.has(node.identifier!)) defs.set(node.identifier!, node);
  for (const node of nodes.reverse()) {
    const target = node.type === "image" ? node : node.type === "imageReference" ? defs.get(node.identifier!) : undefined;
    const url = target?.url && resolve(target.url);
    if (!url || url === target?.url) continue;
    const alt = (node.alt ?? "").replace(/[\\[\]]/g, "\\$&");
    const title = target?.title ? ` "${target.title.replace(/[\\"]/g, "\\$&")}"` : "";
    const destination = url.replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
    md = md.slice(0, node.position!.start.offset!) + `![${alt}](${destination}${title})` + md.slice(node.position!.end.offset!);
  }
  return md;
}

/** Sites whose whole address reads as a Markdown file's name. */
const MD_SITES = new Set(["obsidian.md", "agents.md", "point.md", "999.md"]);
/** A name that is a file, not a site, by how its address is written: Notion keeps the capitals of CLAUDE.md there, where
 *  a site's is lower case. A capital or underscore settles it; an all-lowercase .md or .py is a file too, unless it is a
 *  known site or has a site's parts (www.abc.com.py); brew.sh and docs.rs stay sites. */
const isFileName = (name: string) =>
  !/^www\.|\.(?:com|org|net|edu|gov|gob|co)\.[a-z]+$/i.test(name) &&
  (/^[\w.-]+\.(?:md|py|sh|rs|pl|zip|mov|ps|cc)$/i.test(name) && /[A-Z_]/.test(name) || (/^[\w.-]+\.(?:md|py)$/.test(name) && !MD_SITES.has(name)));

/** A file's name that Notion (or another editor) turned into a link to a site of that name, as the plain name it was:
 *  "[CLAUDE.md](http://CLAUDE.md)" led nowhere, or to whoever owns the address. Only http:// with the name itself as
 *  its text: a link someone made says something else, or is https. Code is left as written. */
export function unlinkFileNames(md: string): string {
  if (!/\]\(<?http:\/\/[\w.-]+\.[a-z]{2,3}\/?>?\)/i.test(md)) return md;
  const { fromMarkdown } = require("mdast-util-from-markdown") as typeof import("mdast-util-from-markdown");
  type Node = { type: string; url?: string; value?: string; children?: Node[]; position?: { start: { offset?: number }; end: { offset?: number } } };
  const found: Node[] = [];
  // The name may be in bold or set as code inside its link, and __init__.py reads as bold though it is the name.
  const words = (n: Node): string | undefined => n.value ?? (n.children?.length === 1 ? words(n.children[0]!) : undefined);
  const inside = (n: Node) => md.slice(n.children![0]!.position!.start.offset!, n.children!.at(-1)!.position!.end.offset!);
  const walk = (n: Node) => {
    const name = n.type === "link" && n.children?.length ? /^http:\/\/([^/]+)\/?$/.exec(n.url!)?.[1] : undefined;
    const text = name && [n.children!.length === 1 ? words(n.children![0]!) : undefined, inside(n).replace(/\\/g, "")];
    if (name && text && isFileName(name) && text.some((t) => t?.toLowerCase() === name.toLowerCase())) found.push(n);
    else n.children?.forEach(walk);
  };
  walk(fromMarkdown(md));
  for (const n of found.reverse()) {
    // Bare, __init__.py would show as a bold "init": its underscores are escaped.
    const name = inside(n).replace(/^__(\w+)__(?=\.)/, "\\_\\_$1\\_\\_");
    md = md.slice(0, n.position!.start.offset!) + name + md.slice(n.position!.end.offset!);
  }
  return md;
}
