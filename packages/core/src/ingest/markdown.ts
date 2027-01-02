import TurndownService from "turndown";
import { flattenRuby, outsideCode, raised } from "./check.ts";
import { mathmlToTex } from "./mathml.ts";
import { lineStart, passageText } from "../text-map.ts";

// An address written out in the text is a link to the reader, just as it stands: "Jeffreys\_prior" led nowhere. On the
// prototype, so Defuddle's own converter does it too.
const escape = TurndownService.prototype.escape;
TurndownService.prototype.escape = (text) => escape(text).replace(/https?:\/\/[^\s<>]+/g, (url) => url.replaceAll("\\_", "_"));

// Plain HTML → Markdown (turndown, the converter Defuddle uses), without
// Defuddle's article heuristics, which drop chapter headings and short chapters.
export const td = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", emDelimiter: "*" });
// Images show only once saved beside the source (src `assets/…`, D96); any other image is dropped.
// Ruby as its letters with their reading in brackets (an EPUB in Japanese), not spaced apart (Codex sweep 4).
td.addRule("ruby", { filter: (n) => n.nodeName === "RUBY", replacement: (_c, n) => flattenRuby((n as HTMLElement).outerHTML) });
// Words struck out are wrong, or taken back: plain, a mistake read as if it were right.
td.addRule("struck", { filter: ["del", "s"], replacement: (words) => (words.trim() ? `~~${words}~~` : "") });
td.addRule("text-only", { filter: (n) => /^(svg|script|style)$/i.test(n.nodeName), replacement: () => "" });
td.addRule("saved-image", {
  filter: "img",
  replacement: (_c, n) => {
    const src = (n as HTMLElement).getAttribute("src") ?? "";
    return src.startsWith("assets/") ? `![${((n as HTMLElement).getAttribute("alt") ?? "").replace(/[\[\]\n]/g, " ")}](${src})` : "";
  },
});
// A formula, MathML or its TeX (`mathSpan`), as TeX the reader draws, on its own lines when it is shown as a block.
td.addRule("math", {
  filter: (n) => isTex(n),
  replacement: (_c, n) => {
    const el = n as HTMLElement;
    const span = el.nodeName === "SPAN";
    const tex = span ? el.getAttribute("data-latex") : mathmlToTex(el);
    if (!tex) return el.textContent ?? "";
    return (span ? el.classList.contains("math-display") : el.getAttribute("display") === "block") ? `\n\n$$\n${tex}\n$$\n\n` : `$$${tex}$$`;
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
export const BLOCK = "p, div, h1, h2, h3, h4, h5, h6, li, blockquote, section, header";
/** Where a link to a place in `page` lands: the heading its target is, holds or sits just before, else the last one above
 *  it, by the words a `#` link names it with (a second "Summary" is `summary-1`; `seen` counts them over a book's pages).
 *  Under a heading, `line` is the line of text it is in, holds or sits before (a figure's is its caption). */
export function headingPlaces(page: Document, seen = new Map<string, number>()): (target: Element) => { head: Element; slug: string; line?: Element } | undefined {
  // The page's elements in reading order, so "before" and "between" are numbers: a book's index has thousands of links.
  const all = Array.from(page.querySelectorAll("*"));
  const at = new Map(all.map((e, n) => [e, n]));
  const heads = all.filter((h) => /^h[1-6]$/i.test(h.tagName) && !h.closest("figure, div.figure, nav") && headingSlug(h.textContent ?? ""));
  const LINE = `${BLOCK}, figcaption, dt, dd, td, th, pre`;
  // The lines of text: one between an anchor and the next heading, or the anchor itself, means it is not that heading's.
  const texts = all.filter((b) => b.matches(LINE) && !b.querySelector(LINE) && !!b.textContent?.trim());
  const slugs = new Map<Element, string>();
  for (const h of heads) {
    const slug = headingSlug(h.textContent ?? "");
    const n = seen.get(slug) ?? 0;
    seen.set(slug, n + 1);
    slugs.set(h, n ? `${slug}-${n}` : slug);
  }
  return (target) => {
    const t = at.get(target);
    if (t === undefined) return undefined;
    // The heading the target is, holds or is in, or the first one after it.
    const within = target.closest("h1, h2, h3, h4, h5, h6");
    const next = heads.find((h) => h === within) ?? heads.find((h) => at.get(h)! >= t);
    const n = next ? at.get(next)! : -1;
    const own = !!next && (next.contains(target) || target.contains(next));
    // An anchor in a line of text is under the heading above it; one set just before a heading names that heading.
    const line = target.closest("p, li, blockquote, td, dd, dt");
    const inText = !!line && line !== target && !!line.textContent?.trim();
    const head = own || (next && !inText && !texts.some((b) => at.get(b)! >= t && at.get(b)! < n)) ? next : heads.findLast((h) => at.get(h)! < t);
    if (!head || head === next) return head && { head, slug: slugs.get(head)! };
    const around = target.closest(LINE);
    const text = around && texts.includes(around) ? around : texts.find((b) => at.get(b)! >= t);
    // A picture with no words: its caption, never the paragraph that happens to follow.
    if (!target.textContent?.trim() && target.matches(":has(img, svg), img, svg") && !(text && (text.closest("figure")?.contains(target) || /^(?:fig|tab|image|diagram|photo|plate)/i.test(text.textContent!.trim())))) return { head, slug: slugs.get(head)! };
    // A table or a formula set as one has no line of its own to go to: the last line above it, nearer than the heading.
    const apart = text?.closest("table");
    const over = apart && texts.findLast((b) => at.get(b)! < at.get(apart)! && !b.contains(apart));
    const to = apart ? (over && at.get(over)! > at.get(head)! ? over : undefined) : text;
    return { head, slug: slugs.get(head)!, line: to?.closest("table, pre, h1, h2, h3, h4, h5, h6") ? undefined : to };
  };
}
/** A text's links to places in itself (`[words](#id)`), outside its code: each with the id or the address `to` answers, or as its words. */
export const placeLinks = (body: string, to: (id: string) => string | undefined): string =>
  body.replace(/^[\s>]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n[\s>]*\1|`[^`\n]+`|(?<![!\\])\[((?:`[^`\n]*`|!\[[^\]\n]*\]\([^)\n]*\)|\\.|[^[\]\\\n`])+)\]\(#([^)\s]+)(?:\s+"(?:\\.|[^"\\])*")?\)/gm, (all, _, words: string | undefined, id: string) => {
    if (words === undefined) return all;
    const place = to(id);
    return place ? `[${words}](${/^https?:/.test(place) ? "" : "#"}${place})` : words;
  });
/** Put at the end of a line a link lands on, until the text is whole and the line can be named. */
export const lineMark = (n: number) => `ORELINE${n}ORELINE`;
/** A text whose links go to marked lines (`#ORELINE3ORELINE`): each goes to its line by the line's first words instead,
 *  as `lineFor` (text-map.ts) reads them, or to the heading `head` knows for it. A line with no words to name it by ("(6)" and a
 *  formula) is the nearest one above that has some. `ids` holds the ones written. */
export function lineLinks(body: string, head: (n: number) => string | undefined): { body: string; ids: Set<string> } {
  const ids = new Set<string>();
  if (!body.includes("ORELINE")) return { body, ids };
  const MARK = / *ORELINE(\d+)ORELINE/g;
  // The text's lines as the Reader has them, paragraphs and list items; "" stands for a heading or a table.
  const texts: string[] = [];
  const marked = new Map<number, number>();
  const named = new Map<number, string | undefined>();
  const seen = new Map<string, number>();
  let fence = "";
  let inside = false;
  for (const line of body.split("\n")) {
    const tick = line.match(/^[\s>]*(`{3,}|~{3,})/)?.[1];
    if (tick && (!fence || tick.startsWith(fence))) fence = fence ? "" : tick;
    if (tick || fence || !line.replace(/^[\s>]+/, "")) {
      inside = false;
      continue;
    }
    const alone = /^[\s>]*(?:#{1,6}\s|\||<!--)/.test(line);
    if (alone) texts.push("");
    // Only its words up to a formula or a note's mark, which the page shows in other letters; a note opens with its number.
    else if (!inside || /^[\s>]*(?:[-*+]|\d+\.)\s/.test(line)) texts.push(passageText(line.replace(/^\[\^([^\]]+)\]: /, "$1 ").replaceAll(MARK, "").split(/\$\$|\[\^/)[0]!) || " ");
    inside = !alone;
    for (const m of line.matchAll(MARK)) if (!line.slice(0, m.index).endsWith("(#")) marked.set(Number(m[1]), texts.length - 1);
    // A bold line that became a heading since it was marked (`boldHeads`).
    const [, head, n] = /^#{1,6} (.+?) *(?:ORELINE(\d+)ORELINE)?$/.exec(line) ?? [];
    if (head) {
      const slug = headingSlug(head);
      const nth = seen.get(slug) ?? 0;
      seen.set(slug, nth + 1);
      if (n) named.set(Number(n), nth ? `${slug}-${nth}` : slug);
    }
  }
  const starts = texts.map(lineStart);
  const slugs = new Set(headingSlugs(body.replaceAll(MARK, "")));
  const name = (n: number) => {
    let i = marked.get(n) ?? -1;
    while (texts[i] && !/\p{L}{3}/u.test(texts[i]!)) i--;
    if (!texts[i]) return head(n);
    const id = headingSlug(texts[i]!.split(/\s+/).slice(0, 8).join(" "));
    // A heading of the same words ("Example") is where that would lead.
    if (slugs.has(id)) return head(n);
    // How many lines down to it start so.
    const want = lineStart(id);
    const nth = starts.slice(0, i + 1).filter((t) => t.startsWith(want)).length;
    const own = nth > 1 ? `${id}~${nth}` : id;
    ids.add(own);
    return own;
  };
  const linked = placeLinks(body, (id) => {
    const n = id.match(/^ORELINE(\d+)ORELINE$/)?.[1];
    if (!n) return id;
    if (!named.has(+n)) named.set(+n, name(+n));
    return named.get(+n);
  });
  return { body: linked.replace(/\n\nORELINE\d+ORELINE$/gm, "").replaceAll(MARK, ""), ids };
}
/** Each heading of a text, as a `#` link names it. */
export const headingSlugs = (body: string) => [...body.matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => headingSlug(m[1]!.replace(/\]\(#[^)\s]*\)/g, "")));
/** Whether a `#` link has a heading to land on: the second of the same words is "words-1". */
export const lands = (slugs: string[], id: string) => {
  const m = /^(.+)-(\d+)$/.exec(id);
  return slugs.includes(id) || (!!m && slugs.filter((s) => s === m[1]).length > Number(m[2]));
};
/** A text with each `#` link that has no heading to land on (a book's page was left out: a cover, a notes page
 *  emptied when its notes moved under their chapters) back to plain words. Read as the Reader reads one
 *  (`headingFor`, apps/desktop/src/heading-link.ts). A link to one of `lines` (`lineLinks`) stays. */
export function liveLinks(body: string, lines?: Set<string>): string {
  const slugs = headingSlugs(body);
  return placeLinks(body, (id) => (lines?.has(id) || lands(slugs, id) ? id : undefined));
}

const letters = (n: number): string => (n > 26 ? letters(Math.floor((n - 1) / 26)) : "") + String.fromCharCode(97 + ((n - 1) % 26));
const roman = (n: number) => ([[100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]] as const).reduce((s, [v, r]) => { for (; n >= v; n -= v) s += r; return s; }, "");
/** A list counted in letters or Roman numerals keeps them, as Markdown counts only in numbers: "Panel B" and "part (c)" in
 *  the text named nothing. */
export function letteredLists(doc: Document) {
  for (const list of Array.from(doc.querySelectorAll('ol[type="a"], ol[type="A"], ol[type="i"], ol[type="I"]'))) {
    if (list.closest(".footnotes, .footnote, #footnotes")) continue;
    const type = list.getAttribute("type")!;
    const ul = doc.createElement("ul");
    if (list.id) ul.id = list.id;
    ul.append(...list.childNodes);
    let n = Number(list.getAttribute("start")) || 1;
    for (const li of ul.querySelectorAll(":scope > li")) {
      const said = (/a/i.test(type) ? letters : roman)(n++);
      const first = li.firstElementChild;
      const at = first?.tagName === "P" && !first.previousSibling?.textContent?.trim() ? first : li;
      at.prepend(`${/[AI]/.test(type) ? said.toUpperCase() : said}. `);
    }
    list.replaceWith(ul);
  }
}
/** Blocks a link can't cross in Markdown. */
export const LINKED = "p, div, h1, h2, h3, h4, h5, h6, ul, ol, li, dl, dt, dd, figure, figcaption, blockquote, section, article, header, footer";
/** A link around whole blocks (a card: `<a><p>Title</p><p>By…</p></a>`) as a link on each block's words: around them
 *  it read as "[", the title and "](address)", a paragraph each. A card with a heading is linked there. */
export function spreadLink(text: string, href: string): string {
  const blocks = text.replace(/^\s*\n|\s+$/g, "").split(/\n(?:[ \t]*\n)+/).filter((b) => b.trim());
  const headed = blocks.some((b) => /^\s*#{1,6}\s/.test(b));
  const one = (block: string) => {
    const [, lead, words] = block.match(/^(\s*(?:(?:[-*+]|\d+\.|#{1,6}|>)\s+)*)([\s\S]*)$/)!;
    return words!.trim() && (!headed || lead!.includes("#")) ? `${lead}[${words!.trim()}](${href})` : block;
  };
  return blocks
    .map((b, i) => (i ? b : b.trimStart()))
    // A table, code or a rule can't be a link's words; a list's items are linked each.
    .map((b) => (/^\s*(?:\||`{3}|~{3}|\${2}\n|(?:[-*_] ?){3,}$)/.test(b) ? b : b.split("\n").every((l) => /^\s*(?:[-*+]|\d+\.)\s/.test(l)) ? b.split("\n").map(one).join("\n") : one(b)))
    .join("\n\n");
}
td.addRule("block-link", {
  filter: (n) => n.nodeName === "A" && /^https?:/i.test(n.getAttribute("href") ?? "") && !!n.querySelector(LINKED),
  replacement: (content, n) => (content.trim() ? `\n\n${spreadLink(content, (n as HTMLElement).getAttribute("href")!.replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29"))}\n\n` : ""),
});
// Any other link that is not a web address has nowhere to land in doc.md: its words stay.
td.addRule("internal-link", {
  filter: (n) => n.nodeName === "A" && !/^https?:/i.test(n.getAttribute("href") ?? ""),
  replacement: (content, n) => {
    const to = (n as HTMLElement).getAttribute(LINK_TO);
    return to && content.trim() ? (/\n\s*\n/.test(content) ? `\n\n${spreadLink(content, `#${to}`)}\n\n` : `[${content}](#${to})`) : content;
  },
});
// React's pages write `colSpan`.
const spans = (c: Element, by: "colspan" | "rowspan") => Math.min(50, Math.max(1, Number(c.getAttribute(by) ?? c.getAttribute(by.replace("span", "Span"))) || 1));
/** How many of a table's first rows are its header. */
function headRows(rows: Element[][]): number {
  const said = (c: Element) => !!c.textContent?.trim();
  const th = (r: Element[]) => r.filter(said).every((c) => c.nodeName === "TH");
  const [top, next] = rows as [Element[], Element[]];
  const filled = top.filter(said);
  // A title over the whole table is no part of its columns' names; one over all but the first is ("Number of Examples").
  if (filled.length < 2 && !(filled.length && spans(filled[0]!, "colspan") > 1 && !said(top[0]!))) return 1;
  const thead = rows.filter((r) => r[0]?.parentElement?.closest("thead")).length;
  // Results marked as a header (LaTeX's converter guesses): its first row is. A count is one from three digits on, a year not.
  const results = (r: Element[]) => r.filter((c) => /^\W*(?:\d+\.\d|(?!(?:19|20)\d\d\W*$)\d[\d,]{2,}\W*$)/.test(c.textContent ?? "")).length > r.filter(said).length / 2;
  if (rows.slice(1, thead).some(results)) return 1;
  // LaTeX sets a second line of the header ("Sequential / Operations") as a row of its own, its first column empty.
  let n = thead > 1 || !next.some(said) || !th(next) || said(next[0]!) ? thead : 2;
  // Groups over their columns, the columns' own names set as the table's first rows: under no row's name, and only words.
  const names = (r: Element[] | undefined) => !!r && r.length > 2 && !said(r[0]!) && r.slice(1).every((c) => /^\P{N}*\p{L}/u.test((c.textContent ?? "").trim()));
  if (thead === 1 && !said(top[0]!) && filled.every((c) => spans(c, "colspan") > 1)) while (n < 4 && names(rows[n])) n++;
  if (thead) return n;
  // No <thead>: its first row says so, its cells reaching down past the row under it.
  const deep = Math.max(...top.map((c) => spans(c, "rowspan")));
  const under = rows.slice(1, deep);
  if (deep > 1 && deep < 4) {
    if (th(top) && under.every(th)) return deep;
    const wide = filled.filter((c) => spans(c, "rowspan") > 1 || spans(c, "colspan") > 1);
    return top[0]!.closest(".ltx_tabular") && wide.length > filled.length / 2 && !under.flat().some((c) => /^[\s\d.,%±+-]*\d[\s\d.,%±+-]*$/.test(c.textContent ?? "")) ? deep : 1;
  }
  return deep === 1 && top.some((c) => spans(c, "colspan") > 1) && th(top) && next.some(said) && th(next) && next.length > top.length ? 2 : 1;
}
/** A header of two or more rows as one, each column named by all that stands over it ("BLEU EN-DE"): Markdown's tables
 *  have one header row, so the second read as the table's first line, and its columns went by "BLEU" and nothing. */
export function joinHeads(doc: Document): void {
  for (const table of Array.from(doc.querySelectorAll("table"))) {
    if (table.querySelector("table") || table.closest("pre, code")) continue;
    const trs = Array.from(table.querySelectorAll("tr"));
    const rows = trs.map((tr) => children(tr, /^t[hd]$/i));
    if (rows.length < 3 || !rows[0]!.length || !rows[1]!.length) continue;
    const n = headRows(rows);
    if (n < 2 || n > 4 || n >= rows.length) continue;
    // A cell that reaches past the header is a row's.
    if (rows.slice(0, n).some((r, y) => r.some((c) => y + spans(c, "rowspan") > n))) continue;
    // Not a header's words: a layout table, or rows of text.
    if (rows.slice(0, n).flat().some((c) => (c.textContent ?? "").length > 120 || c.querySelector("img, ul, ol, pre"))) continue;
    const columns: Element[][] = [];
    const taken = new Set<string>();
    rows.slice(0, n).forEach((cells, y) => {
      let x = 0;
      for (const c of cells) {
        while (taken.has(`${x},${y}`)) x++;
        for (let i = 0; i < spans(c, "colspan"); i++, x++) {
          (columns[x] ??= []).push(c);
          for (let j = 1; j < spans(c, "rowspan"); j++) taken.add(`${x},${y + j}`);
        }
      }
    });
    const head = Array.from(columns, (over = []) => {
      const cell = doc.createElement("th");
      for (const c of over) if (c.textContent?.trim()) cell.append(cell.childNodes.length ? " " : "", ...Array.from(c.childNodes, (k) => k.cloneNode(true)));
      return cell;
    });
    trs[0]!.replaceChildren(...head);
    for (const tr of trs.slice(1, n)) tr.remove();
  }
}
// Tables as GFM tables (the first row is the header), each cell's text on one line. Only the table's
// own rows and cells count: a table nested in a cell (a layout table) is that cell's text, not more rows.
const children = (el: Element, names: RegExp) => Array.from(el.children).filter((c) => names.test(c.nodeName));
const isTex = (n: Node) => (n.nodeName === "SPAN" && (n as Element).classList.contains("math") && (n as Element).hasAttribute("data-latex")) || /^(?:\w+:)?math$/i.test(n.nodeName);
/** A formula in a cell, in its line. A `|` in it would end the cell, and escaped it is TeX's `‖`: both by name. */
const cellTex = (el: Element) => {
  const tex = td.turndown(el.outerHTML);
  return tex.startsWith("$$") ? tex.replace(/\\\|/g, "\\Vert ").replace(/\|/g, "\\vert ") : tex;
};
/** A cell's text, with a space where its blocks (a nested table's cells, lines, list items) meet. A link keeps
 *  where it goes: a cell that is one link (a notebook's "Run in Google Colab") was its words alone. */
const cellText = (el: Element): string =>
  Array.from(el.childNodes)
    .map((n) => (n.nodeType === 3 ? n.textContent ?? "" : isTex(n) ? cellTex(n as Element) : n.nodeName === "IMG" ? ` ${td.turndown((n as Element).outerHTML)} ` : n.nodeName === "A" && /^(?:https?:|mailto:)/i.test((n as Element).getAttribute("href") ?? "") && !(n as Element).querySelector("img") && cellText(n as Element).trim() ? `[${cellText(n as Element).replace(/\s+/g, " ").trim().replace(/([[\]])/g, "\\$1")}](${(n as Element).getAttribute("href")!.replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29")})` : n.nodeName === "A" && (n as Element).hasAttribute(LINK_TO) ? td.turndown((n as Element).outerHTML) : n.nodeType === 1 ? (/^(td|th|tr|p|div|li|br)$/i.test(n.nodeName) ? ` ${cellText(n as Element)} ` : cellText(n as Element)) : ""))
    .join("");
td.addRule("table", {
  filter: "table",
  replacement: (_c, node) => {
    const table = node as HTMLTableElement;
    const trs = children(table, /^(tr|thead|tbody|tfoot)$/i).flatMap((g) => (g.nodeName.toLowerCase() === "tr" ? [g] : children(g, /^tr$/i)));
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

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i"))?.slice(1).find((v) => v !== undefined)?.replace(/&(?:amp|#38);/g, "&").replace(/&(?:quot|#34);/g, '"').replace(/&(?:#39|apos);/g, "'").trim() ?? "";
/** Another page set in this one (a simulation, a chart) as a link to it where it stood: the reader shows no raw HTML, so
 *  "Try toggling the green checkbox" had nothing above it. `keep` holds the link back from what reads the text next. */
export const frameLinks = (md: string, keep = (link: string) => link): string =>
  !/<iframe\b/i.test(md) ? md : outsideCode(md, (s) =>
    // One named in a sentence (`\<iframe>`) is a word; one written without its end stops at its own tag.
    s.replace(/(?<!\\)<iframe\b[^>]*\bsrc\s*=[^>]*>(?:(?<!\/>)(?:(?!<iframe\b|\n\s*\n)[\s\S])*?<\/iframe>)?/gi, (tag) => {
      const src = attr(tag, "src").replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
      const page = URL.parse(src);
      if (!page || !/^https?:$/.test(page.protocol)) return "";
      return keep(`[${attr(tag, "title").replace(/[[\]\n]/g, " ").trim().replace(/^CodePen Embed \S+$/, "Demo on CodePen") || (page.hostname.endsWith("libsyn.com") ? "Listen to the episode" : "") || `Interactive on ${page.hostname.replace(/^www\./, "")}`}](${src})`);
    }));

/** The pictures a Markdown file writes as HTML (a README centring its diagrams: `<p align="center"><img src="…">`) as
 *  Markdown's own, and its HTML blocks with them: the reader shows no raw HTML, so 24 of a guide's 34 diagrams were
 *  missing without a word. Code is left as written. */
export function htmlToMarkdown(md: string): string {
  const pictures: string[] = [];
  const hold = (md: string) => `ORE0PICTURE${pictures.push(md) - 1}ORE0`;
  const held = outsideCode(md, (s) =>
    s.replace(/<img\b[^>]*>(?:\s*<\/img>)?/gi, (tag) => {
      const src = attr(tag, "src").replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
      return src ? hold(`![${attr(tag, "alt").replace(/[[\]\n]/g, " ")}](${src})`) : "";
    }).replace(/<picture\b[^>]*>([\s\S]*?)<\/picture>/gi, (_, inside: string) => inside.replace(/<source\b[^>]*>/gi, "").trim()),
  );
  const blocks = htmlBlocksToMarkdown(frameLinks(held, hold));
  // A linked picture outside any block.
  const linked = outsideCode(blocks, (s) => s.replace(/<a\b[^>]*>\s*(ORE0PICTURE\d+ORE0)\s*<\/a>/gi, (tag, p: string) => (/^https?:/i.test(attr(tag, "href")) ? `[${p}](${attr(tag, "href")})` : p)));
  return inlineTags(linked).replace(/ORE0PICTURE(\d+)ORE0/g, (_, n) => pictures[+n]!);
}

/** Tags written inside a line of Markdown as Markdown: a README's `<a href="…">tutorial</a>` lost its link and
 *  `<em>` its slant, since the reader shows no raw HTML. */
const inlineTags = (md: string): string =>
  outsideCode(md, (s) => {
    const marked = (tag: string, mark: string) => (text: string) => text.replace(new RegExp(`<${tag}(?:\\s[^>]*)?>([^<\\n]*?\\S[^<\\n]*?)</${tag}>`, "gi"), (_, words: string) => `${/^\s/.test(words) ? " " : ""}${mark}${words.trim()}${mark}${/\s$/.test(words) ? " " : ""}`);
    let out = s;
    for (const [tag, mark] of [["em", "*"], ["i", "*"], ["strong", "**"], ["b", "**"]] as const) out = marked(tag, mark)(out);
    return out.replace(/<a\b[^>]*>([^<\n]*?\S[^<\n]*?)<\/a>/gi, (tag, words: string) => {
      const to = attr(tag.slice(0, tag.indexOf(">") + 1), "href");
      return /^(?:https?:|#|mailto:)/i.test(to) && !/\]\(/.test(words) ? `[${words.trim()}](${to.replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29")})` : words;
    })
      // 10<sup>6</sup> is no 106. Words set small ("<sub>Built by us</sub>") are words.
      .replace(/<(sup|sub)\b[^>]*>([^<\n]*)<\/\1>/gi, (_, kind: string, t: string) => raised(kind.toLowerCase() as "sup" | "sub", t.trim()) ?? (/^\S{1,12}$/.test(t) && /\d/.test(t) ? `${/sup/i.test(kind) ? "^" : "_"}(${t})` : t))
      .replace(/<(?:span|small|u|ins|font)\b[^>]*>([^<\n]*)<\/(?:span|small|u|ins|font)>/gi, "$1");
  });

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
