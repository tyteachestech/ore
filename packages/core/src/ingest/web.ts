import { Readability } from "@mozilla/readability";
import { inlineMath } from "./inline-math.ts";
export { inlineMath };
import { Defuddle } from "defuddle/node";
import { parseHTML } from "linkedom";
import type { Asset } from "../items.ts";
import { assetName, MAX_IMAGE, MAX_TOTAL } from "./assets.ts";
import { chartLinks, drawCharts, HELD } from "./charts.ts";
import { cleanAuthor, cleanDate, escapeMarkdown, flattenRuby, FROM_TAB } from "./check.ts";
import { td, unlinkFileNames } from "./markdown.ts";
import { plainText } from "./plain.ts";
import { joinMatrixTables } from "./mathml.ts";
import { chatMarkdown, notionMarkdown } from "./rendered.ts";
import { courseSequence } from "./sequence.ts";
import { youtubeId } from "./youtube.ts";

export interface WebDoc {
  title: string;
  author?: string;
  published?: string;
  markdown: string;
  /** A course player whose transcript is required for this page (D92). */
  lessonVideo?: string;
  /** A chat he had with an AI, shared from its app: whose it is. */
  chat?: "claude";
  /** Pictures the page draws itself (its Vega charts), which the Markdown shows as `assets/<name>`. */
  assets?: Asset[];
}

/** An embedded player's page: YouTube, Vimeo or Loom, else null. */
function videoPage(src: string): string | null {
  const yt = /youtube(?:-nocookie)?\.com\/embed\//.test(src) && youtubeId(src);
  if (yt) return `https://www.youtube.com/watch?v=${yt}`;
  const vimeo = src.match(/player\.vimeo\.com\/video\/(\d+)/)?.[1];
  if (vimeo) return `https://vimeo.com/${vimeo}`;
  const loom = src.match(/loom\.com\/embed\/(\w+)/)?.[1];
  return loom ? `https://www.loom.com/share/${loom}` : null;
}

/** Embedded videos become links where they stood, with any poster and surrounding caption. */
function videoLinks(document: Document, url: string) {
  for (const f of Array.from(document.querySelectorAll("iframe"))) {
    const page = videoPage(f.getAttribute("src") ?? f.getAttribute("data-src") ?? "");
    if (!page) continue;
    const p = document.createElement("p");
    const a = document.createElement("a");
    a.setAttribute("href", page);
    const title = f.getAttribute("title")?.trim();
    a.textContent = title ? `Video: ${title}` : `Video on ${/youtube/.test(page) ? "YouTube" : /vimeo/.test(page) ? "Vimeo" : "Loom"}`;
    p.appendChild(a);
    f.replaceWith(p);
  }
  const webUrl = (value: string | null, base: string) => {
    if (!value?.trim()) return undefined;
    const parsed = URL.parse(value, base);
    return parsed && (parsed.protocol === "https:" || parsed.protocol === "http:") ? parsed.href : undefined;
  };
  const base = webUrl(document.querySelector("base[href]")?.getAttribute("href") ?? null, url) ?? url;
  const mediaUrl = (node: Element, attr: "src" | "poster") =>
    webUrl(node.getAttribute(attr), base) ?? webUrl(node.getAttribute(`data-${attr}`), base);
  // The image-figure rule keeps only an image and caption, discarding the video link beside a poster.
  for (const figure of document.querySelectorAll("figure:has(video)")) {
    const group = document.createElement("div");
    for (const attr of figure.attributes) group.setAttribute(attr.name, attr.value);
    group.append(...figure.childNodes);
    figure.replaceWith(group);
  }
  for (const video of document.querySelectorAll("video")) {
    const sources = [video, ...video.querySelectorAll("source")];
    const src = sources.map((node) => mediaUrl(node, "src")).find(Boolean);
    const poster = sources.map((node) => mediaUrl(node, "poster")).find(Boolean);
    const title = video.getAttribute("title")?.trim();
    const block = document.createElement(video.closest("p") ? "span" : "p");
    if (poster) {
      const img = document.createElement("img");
      img.setAttribute("src", poster);
      img.setAttribute("alt", title || "Video preview");
      block.append(img, document.createElement("br"));
    }
    if (src) {
      const link = document.createElement("a");
      link.href = src;
      link.textContent = title ? `Video: ${title}` : "Video";
      block.append(link);
    } else {
      block.append("Video unavailable. Open the original page to watch.");
    }
    video.replaceWith(block);
  }
  // A figure the page's script draws (a canvas; ciechanow.ski's empty drawing boxes) can't come in: a line stands
  // where it stood, as for a video with no file, so the words that point at it don't point at nothing (D96).
  // Why not every empty box with an id: ad slots are those too. Reopen with the next site whose boxes are missed.
  for (const drawn of document.querySelectorAll("canvas, div.drawer_container:empty")) {
    // Not a figure: one that is hidden or has no size (a measuring canvas), one laid over the page (confetti), one
    // inside a line of text.
    const style = drawn.getAttribute("style") ?? "";
    if (drawn.closest("[hidden], [aria-hidden=true], a, span, button, nav, header, footer") || /display\s*:\s*none|visibility\s*:\s*hidden|position\s*:\s*(?:fixed|absolute)|pointer-events\s*:\s*none/i.test(style) || ["width", "height"].some((d) => /^0(?:px)?$/.test(drawn.getAttribute(d) ?? ""))) continue;
    if (drawn.textContent?.trim() || drawn.querySelector("img, picture, svg")) continue;
    const p = document.createElement("p");
    const em = document.createElement("em");
    em.textContent = "An interactive figure was here. Open the original page to use it.";
    p.append(em);
    drawn.replaceWith(p);
  }
}

/** A line break inside a table cell arrives as `<br>` (the extractor, since 0.19.13). The Reader shows no raw HTML,
 *  so the cell's two lines ran together as one word: the break is a space. Code keeps what it shows. */
export const cellBreaks = (md: string) => {
  let fence: string | undefined;
  return md.split("\n").map((line) => {
    const [, mark, rest] = line.match(/^[\s>]*(`{3,}|~{3,})(.*)$/) ?? [];
    // Only a bare line of marks closes a block: "```js" inside one is a line of the code it shows (F1410).
    if (mark && (fence ? mark.startsWith(fence) && !rest!.trim() : true)) fence = fence ? undefined : mark;
    // A row, also inside a quote (a forum reply). `\<br>` is the tag's name as words, and `\`` opens no code.
    if (fence || mark || !/^\s*(?:>\s*)*\|.*(?<!\\)<br\s*\/?>/i.test(line)) return line;
    return line.replace(/(?<!\\)(`+)(?!`)[\s\S]+?(?<!`)\1(?!`)|\s*(?<!\\)<br\s*\/?>\s*/gi, (all, code: string | undefined) => (code ? all : " "));
  }).join("\n");
};

// The extractor writes a mark's brackets as it found them or as `&#91;3&#93;` (0.19.13): both are read.
const strayMarks = (md: string) =>
  md.replace(/(?:^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[^\S\n]*(?=\n|$)|`[^`\n]+`|<sup\b[^>]*>\s*(?:<span\b[^>]*>\s*)?<a\s[^>]*href="#[^"]*"[^>]*>\s*(\[|&#91;)?(\d{1,4})(\]|&#93;)?\s*<\/a>\s*(?:<\/span>\s*)?<\/sup>/g,
    (all: string, _fence: string | undefined, open: string | undefined, n: string | undefined, close: string | undefined) =>
      n === undefined ? all : new RegExp(`^\\[\\^${n}\\]:`, "m").test(md) ? `[^${n}]` : `<sup>${open ? "[" : ""}${n}${close ? "]" : ""}</sup>`)
    // A mark whose note is on another page (the Stanford Encyclopedia's notes.html) is a link to it.
    .replace(/(?:^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[^\S\n]*(?=\n|$)|`[^`\n]+`|<sup\b[^>]*>\s*(?:\[|&#91;)?\s*<a\s[^>]*href="((?!#)[^"\s)]+)"[^>]*>\s*(\d{1,4})\s*<\/a>\s*(?:\]|&#93;)?\s*<\/sup>/g,
      (all: string, _fence: string | undefined, href: string | undefined, n: string | undefined) => (n === undefined ? all : `[\\[${n}\\]](${href})`));

/** Footnotes in a list Defuddle doesn't know (Wait But Why's second, "footnotes2" list): marked the
 *  way it reads them, so they become Markdown footnotes and their markers jump to them. A list is
 *  footnotes when text outside it links to its items and its items link back to those markers. */
/** Notes kept as plain "[1] …" runs of text, each marked by `<a name="f1n">` and pointed at by a "[1]" in the text
 *  (Paul Graham's essays, F954): the extractor sees no footnotes, so the marks stayed "[1]" and the notes a run of
 *  paragraphs. Each mark becomes a footnote reference and the notes a footnote list where the first one stood. */
function plainNotes(document: Document) {
  const notes: { a: Element; marks: Element[] }[] = [];
  for (const a of Array.from(document.querySelectorAll("a[name]"))) {
    const name = a.getAttribute("name")!;
    const n = a.textContent?.trim() ?? "";
    if (!/^\d{1,3}$/.test(n) || !/\[$/.test(a.previousSibling?.textContent ?? "") || !/^\]/.test(a.nextSibling?.textContent ?? "")) continue;
    const marks = Array.from(document.querySelectorAll(`a[href="#${name}"]`)).filter((m) => m.textContent?.trim() === n);
    if (marks.length) notes.push({ a, marks });
  }
  if (notes.length < 1) return;
  const list = document.createElement("ol");
  const box = document.createElement("div");
  box.className = "footnotes";
  box.appendChild(list);
  const home = notes[0]!.a.parentElement!;
  // A "[" just before a mark and a "]" just after it, in the text or its font tag.
  const unbracket = (el: Element) => {
    let at: Element = el;
    while (at.parentElement && !at.previousSibling && !at.nextSibling) at = at.parentElement;
    const before = at.previousSibling, after = at.nextSibling;
    if (before?.nodeType === 3 && after?.nodeType === 3 && /\[\s*$/.test(before.textContent!) && /^\s*\]/.test(after.textContent!)) {
      before.textContent = before.textContent!.replace(/\[\s*$/, "");
      after.textContent = after.textContent!.replace(/^\s*\]/, "");
    }
    return at;
  };
  for (const { a, marks } of notes) {
    const name = a.getAttribute("name")!;
    const n = a.textContent!.trim();
    marks.forEach((m, i) => {
      const sup = document.createElement("sup");
      sup.id = `fnref-${name}${i ? `-${i}` : ""}`;
      const link = document.createElement("a");
      link.setAttribute("href", `#${name}`);
      link.textContent = n;
      sup.appendChild(link);
      unbracket(m).replaceWith(sup);
      // A mark sits on its word, as "in.[^1]", not after the line break before it.
      while (sup.parentElement && sup.parentElement.tagName === "FONT" && sup.parentElement.textContent!.trim() === n) sup.parentElement.replaceWith(sup);
      const prev = sup.previousSibling;
      if (prev?.nodeType === 3) prev.textContent = prev.textContent!.replace(/\s+$/, "");
    });
    // The note: from after its "]" to the blank line (two breaks) that ends it.
    const li = document.createElement("li");
    li.id = name;
    a.previousSibling!.textContent = a.previousSibling!.textContent!.replace(/\[$/, "");
    let node = a.nextSibling;
    a.remove();
    if (node) node.textContent = node.textContent!.replace(/^\]\s*/, "");
    while (node) {
      const next: ChildNode | null = node.nextSibling;
      if (node.nodeName === "BR") {
        let after = next;
        while (after?.nodeType === 3 && !after.textContent!.trim()) after = after.nextSibling;
        if (after?.nodeName === "BR") break;
      }
      li.appendChild(node);
      node = next;
    }
    // A note with a quote in it keeps its words around the quote as paragraphs (the reader keeps only its blocks).
    if (li.querySelector("blockquote, p, div, ul, ol, pre, table")) {
      let p: Element | null = null;
      for (const c of Array.from(li.childNodes)) {
        if (c.nodeType === 1 && /^(BLOCKQUOTE|P|DIV|UL|OL|PRE|TABLE)$/.test(c.nodeName)) p = null;
        else if (c.nodeName !== "BR" && (c.nodeType !== 3 || c.textContent!.trim())) (p ??= li.insertBefore(document.createElement("p"), c)).appendChild(c);
      }
    }
    list.appendChild(li);
  }
  // At the end of the text the notes were in: a block inside its run of breaks would end that run's paragraphs.
  home.appendChild(box);
}

/** Distill's first template marks a note `<dt-fn><sup><span id="fn-1">1</span></sup></dt-fn>` and lists the notes in
 *  `<dt-fn-list>` at the end, with no link from one to the other (the page's script shows a note on hover): the
 *  marks came in as bare raised numbers and the notes as a numbered list under "Footnotes" (F1245). Mark N is
 *  note N, so each is linked the way the extractor reads footnotes. */
function distillNotes(document: Document) {
  const list = document.querySelector("dt-fn-list > ol");
  const notes = list ? Array.from(list.children).filter((li) => li.tagName === "LI") : [];
  const marks = Array.from(document.querySelectorAll("dt-fn")).filter((m) => !m.closest("dt-fn-list"));
  if (!notes.length || marks.length !== notes.length || marks.some((m, i) => m.textContent?.trim() !== String(i + 1))) return;
  marks.forEach((m, i) => {
    const sup = document.createElement("sup");
    sup.id = `fnref-dt-fn-${i + 1}`;
    const link = document.createElement("a");
    link.setAttribute("href", `#dt-fn-${i + 1}`);
    link.textContent = String(i + 1);
    sup.appendChild(link);
    m.replaceWith(sup);
    // A mark sits on its word, as "slopes.[^1]".
    const prev = sup.previousSibling;
    if (prev?.nodeType === 3) prev.textContent = prev.textContent!.replace(/\s+$/, "");
    notes[i]!.id = `dt-fn-${i + 1}`;
  });
  const box = document.createElement("div");
  box.className = "footnotes";
  const home = list!.parentElement!;
  const title = home.previousElementSibling;
  if (title && /^H[2-6]$/.test(title.tagName) && /^footnotes$/i.test(title.textContent?.trim() ?? "")) title.remove();
  home.replaceWith(box);
  box.appendChild(list!);
}

function footnoteLists(document: Document) {
  const inPage = new Map<string, Element[]>();
  for (const a of Array.from(document.querySelectorAll('a[href^="#"]'))) {
    const id = a.getAttribute("href")!.slice(1);
    if (id) inPage.set(id, [...(inPage.get(id) ?? []), a]);
  }
  for (const list of Array.from(document.querySelectorAll("ol, ul"))) {
    if (list.closest(".footnotes, .footnote, #footnotes")) continue;
    const items = Array.from(list.children).filter((li) => li.tagName === "LI" && li.id && inPage.has(li.id));
    const refs = items.flatMap((li) => inPage.get(li.id)!.filter((a) => !list.contains(a)));
    const backs = items.filter((li) => Array.from(li.querySelectorAll('a[href^="#"]')).some((a) => refs.some((r) => r.id && a.getAttribute("href") === `#${r.id}`)));
    if (!refs.length || backs.length * 2 < items.length) continue;
    for (const r of refs) r.classList.add("footnote-anchor");
    const box = document.createElement("div");
    box.className = "footnotes";
    list.replaceWith(box);
    box.appendChild(list);
  }
}

/** A Sphinx cross-reference to its own page (`<a class="reference internal" href="#…">`, the Python, Django and
 *  PyTorch docs' "As discussed in A Word About Names and Objects"): Defuddle takes an in-page link classed
 *  `reference` for a citation marker and drops it with its words. A real marker's text is a number or a mark. */
function crossRefs(document: Document) {
  for (const a of Array.from(document.querySelectorAll('a.reference[href^="#"]')))
    if (!/^\s*[\[(]?\s*(\d+|[*†‡§a-z])\s*[\])]?\s*$/i.test(a.textContent ?? "")) a.classList.remove("reference");
}

/** A page's own element inside a sentence (Distill's `<dt-cite>` and `<dt-fn>`, `<d-cite>`, `<d-footnote>`) read as
 *  inline: the extractor doesn't know the tag, takes it for a block, and splits the sentence into three paragraphs
 *  ("a popular story about momentum", "[1, 2, 3]", ": gradient descent is…"). Its formulas keep their own tags. */
function inlineCustom(document: Document) {
  for (const el of Array.from(document.querySelectorAll("p *, li *")).reverse()) {
    // MathJax's own elements (mjx-container, mjx-mi…) are what the extractor rebuilds a formula from (code review).
    if (!el.tagName.includes("-") || /-math$|^mjx-/i.test(el.tagName) || el.closest("svg, math")) continue;
    const span = document.createElement("span");
    while (el.firstChild) span.appendChild(el.firstChild);
    el.replaceWith(span);
  }
}

const SECTION_NUMBER = /^\s*\d+(?:\.\d+)*\.?\s+/;

/** A section's heading in a `<header>` of its own (Brilliant's wiki: `<header class="section-header"><h2>…`): the
 *  extractor drops every header as the site's, with the heading. One that holds a section heading and nothing
 *  else is that heading. And a box in the running text classed as a modal (Brilliant's worked problems,
 *  `problem-modal-container`) is content: the extractor drops modals as pop-ups, which sit outside the text. */
function sectionHeaders(document: Document) {
  const text = (e: Element) => (e.textContent ?? "").replace(/\s+/g, "");
  for (const h of Array.from(document.querySelectorAll("header"))) {
    const heads = Array.from(h.querySelectorAll("h2, h3, h4, h5, h6"));
    if (!heads.length || h.querySelector("h1, nav") || heads.map(text).join("") !== text(h)) continue;
    h.replaceWith(...Array.from(h.childNodes));
  }
  const BOX = new Set(["more", "related", "comment", "comments", "share", "popular", "recommended", "promo", "newsletter", "subscribe", "sponsored", "trending"]);
  const LINKS = new Set([...BOX, "posts", "articles", "stories", "reading", "from", "you", "also", "like", "may", "our", "the", "this", "on", "in", "next", "read"]);
  // The words the extractor finds inside a class or id, as parts of words ("recommend" in "recommendation").
  const BOX_WORD = /more|related|comment|share|popular|recommend|promo|newsletter|subscribe|sponsor|trending/;
  const slug = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  // A section is named by its first child, a heading or a fold-out box's summary. The extractor reads a name with a
  // word of its link boxes in it ("Related", "Popular", "Recommended") as a box of links: it drops the section when
  // it holds under 200 words (F868, "1.1 Related Work"; "Popular myths about lighthouses"), and drops a block whose
  // id holds such a word (`id="related-work"`, ai-2027.com's `id="the-slowdown-ending-is-not-a-recommendation"`)
  // whatever it holds. A name that says what the section teaches, not only what a box of links says ("More
  // stories", "5 Related posts" keep theirs), over prose that isn't mostly links, is the text: it is marked as
  // content and loses an id made from its words. Markdown keeps no ids, so nothing else is lost.
  const nameOf = (el: Element) => {
    const first = el.firstElementChild;
    return first?.matches("h2, h3, h4, h5, h6, summary") ? (first.textContent ?? "").replace(SECTION_NUMBER, "") : undefined;
  };
  const teaches = (name: string) => slug(name).split("-").some((w) => w && !LINKS.has(w));
  const prose = (el: Element) => {
    const text = (el.textContent ?? "").replace(/\s+/g, " ");
    const linked = Array.from(el.querySelectorAll("a")).reduce((n, a) => n + (a.textContent ?? "").length, 0);
    return Array.from(el.querySelectorAll("p")).some((p) => /[.?!]["”’)]?\s*$/.test((p.textContent ?? "").trim()) && (p.textContent ?? "").trim().split(/\s+/).length >= 8) && linked < 0.3 * text.length;
  };
  for (const el of Array.from(document.querySelectorAll("section, div, details"))) {
    const name = nameOf(el);
    if (name !== undefined && teaches(name) && !el.closest("aside, nav") && prose(el)) el.classList.add("section-content");
  }
  // The id can sit on the heading's wrapper or on the next block (Brilliant's `section-more-examples`).
  const named = Array.from(document.querySelectorAll("h2, h3, h4, h5, h6, summary"))
    .map((h) => slug((h.textContent ?? "").replace(SECTION_NUMBER, "")))
    .filter((t) => BOX_WORD.test(t) && teaches(t));
  for (const el of Array.from(document.querySelectorAll("[id]")))
    if (named.some((t) => el.id.toLowerCase().endsWith(t))) el.removeAttribute("id");
  for (const m of Array.from(document.querySelectorAll('[class*="modal" i]'))) {
    let prev = m.previousElementSibling;
    while (prev && !(prev.textContent ?? "").trim()) prev = prev.previousElementSibling;
    // A sign-up, log-in or cookie box is the site's pop-up wherever it sits (code review).
    if (prev?.tagName !== "P" || m.closest('[role="dialog"], [aria-modal="true"]') || /sign-?up|log-?in|newsletter|subscribe|cookie|popup|consent|paywall/i.test(m.className)) continue;
    m.className = m.className.split(/\s+/).filter((c) => !/modal/i.test(c)).join(" ");
  }
}

/** Merged cells spread out, so each row reads whole as a Markdown table: a cell spanning rows repeats
 *  its text in each, one spanning columns leaves the rest empty. Without it the rows below a merged
 *  cell shift left under the wrong headings. */
function flatTables(document: Document) {
  // A small table nested in a cell (a value and its unit) becomes that cell's text, innermost first:
  // Defuddle would otherwise keep the inner one and spill the outer table's rows as plain text. A
  // table that holds the page's text (an essay laid out in tables, like paulgraham.com) is content:
  // flattening it would run its paragraphs, links and images into one line.
  for (const inner of Array.from(document.querySelectorAll("table table")).reverse()) {
    if (inner.querySelector("p, br, div, img, ul, ol, pre, blockquote, h1, h2, h3, h4, h5, h6, a") || (inner.textContent ?? "").length > 300) continue;
    const span = document.createElement("span");
    span.textContent = Array.from(inner.querySelectorAll("th,td"))
      .map((c) => c.textContent?.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join(" ");
    inner.replaceWith(span);
  }
  for (const table of Array.from(document.querySelectorAll("table"))) {
    const rows = Array.from(table.querySelectorAll("tr")).filter((tr) => tr.closest("table") === table);
    // A table of one column is a list of lines (the Feynman Lectures' summaries, F2197): the reader ran its cells
    // into one paragraph with no space between them.
    // One with a header, or one that lays out other tables (Hacker News), is kept.
    const listing = /\b(?:highlight|code|hljs|listing)\b/i.test([table, ...table.querySelectorAll("td")].map((e) => e.className).join(" ")) || !!table.closest("[class*=highlight]");
    if (rows.length > 1 && !table.querySelector("th, table") && !table.closest("table table, td") && rows.every((tr) => tr.querySelectorAll(":scope > td").length <= 1)) {
      // Code set a line to a row.
      if (listing) {
        const pre = document.createElement("pre");
        pre.append(Object.assign(document.createElement("code"), { textContent: rows.map((tr) => (tr.textContent ?? "").replace(/^\n+|\s+$/g, "")).join("\n") }));
        table.replaceWith(pre);
        continue;
      }
      const lines = rows.map((tr) => {
        const cell = tr.querySelector("td");
        const line = document.createElement(cell?.querySelector("p, div, table, ul, ol, pre, blockquote, h1, h2, h3, h4, h5, h6") ? "div" : "p");
        line.append(...(cell?.childNodes ?? []));
        // Where a link to the row lands (a note kept in a table).
        const id = tr.id || cell?.id;
        if (id) line.id = id;
        return line;
      }).filter((p) => p.textContent?.trim() || p.querySelector("img"));
      const caption = document.createElement("p");
      caption.append(...(table.querySelector("caption")?.childNodes ?? []));
      table.replaceWith(...(caption.textContent?.trim() ? [caption] : []), ...lines);
      continue;
    }
    if (!rows.some((tr) => Array.from(tr.children).some((c) => c.hasAttribute("rowspan") || c.hasAttribute("colspan")))) continue;
    const below: { col: number; cell: Element; left: number }[] = [];
    for (const tr of rows) {
      const cells = Array.from(tr.children).filter((c) => /^t[hd]$/i.test(c.tagName));
      const out: Element[] = [];
      const fill = () => {
        for (let p = below.find((b) => b.col === out.length && b.left > 0); p; p = below.find((b) => b.col === out.length && b.left > 0)) {
          out.push(p.cell.cloneNode(true) as Element);
          p.left--;
        }
      };
      for (const c of cells) {
        fill();
        const rs = Math.min(Number(c.getAttribute("rowspan")) || 1, 50);
        const cs = Math.min(Number(c.getAttribute("colspan")) || 1, 50);
        c.removeAttribute("rowspan");
        c.removeAttribute("colspan");
        if (rs > 1) below.push({ col: out.length, cell: c, left: rs - 1 });
        out.push(c);
        for (let i = 1; i < cs; i++) out.push(document.createElement(c.tagName));
      }
      fill();
      tr.replaceChildren(...out);
    }
  }
}

/** Tables an extractor kept as raw HTML (rowspans, math in cells), which the reader never renders,
 *  as Markdown tables of their cells' text. */
function htmlTables(md: string): string {
  const convert = (t: string) => {
    const { document } = parseHTML(`<html><body>${t}</body></html>`);
    return td.turndown(document.body as unknown as HTMLElement).trim();
  };
  // A whole table, nested ones included: the first `</table>` after `<table>` may close an inner one.
  // A `<table>` in code (a tutorial on HTML) is text to show, not a table: fences and code spans are skipped.
  let out = "";
  let pos = 0;
  let depth = 0;
  let start = 0;
  for (const m of md.matchAll(/(?:^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[^\S\n]*(?=\n|$)|`[^`\n]+`|<\/?table\b[^>]*>/gi)) {
    if (m[0][0] !== "<") continue;
    if (m[0][1] !== "/") {
      if (depth++ === 0) start = m.index;
    } else if (depth > 0 && --depth === 0) {
      const end = m.index + m[0].length;
      out += md.slice(pos, start) + convert(md.slice(start, end));
      pos = end;
    }
  }
  return out + md.slice(pos);
}

/** Defuddle's extractors log fetch failures (Reddit's feed) as stack traces; the add says what failed. */
async function quiet<T>(f: () => Promise<T>): Promise<T> {
  const error = console.error;
  console.error = () => {};
  try {
    return await f();
  } finally {
    console.error = error;
  }
}

/** A title without its site or book. A page says which part is which in four ways: its own heading is the
 *  title's start, with the rest after a dash or in brackets ("Интервальные повторения — Википедия", "Memory
 *  (Stanford Encyclopedia of Philosophy)"); its top heading is the book and a heading under it the chapter
 *  (an mdBook's "What is Ownership? - The Rust Programming Language"); it names its site (og:site_name); or its
 *  address does (gutenberg.org's "| Project Gutenberg"). A dash none of them explains is the title's own.
 *  Defuddle drops a site name it can match to the link ("- Wikipedia"), which misses these. */
function siteless(title: string, page: { h1: string[]; h2: string[]; site?: string; url: string }): string {
  // A docs heading ends with its link mark (Sphinx's "#", "¶").
  const flat = (s: string) => s.replace(/\s+/g, " ").trim().replace(/\s*[¶#]$/, "");
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const t = flat(title);
  const h1 = page.h1.map(flat).filter(Boolean);
  for (const h of h1) {
    const rest = same(t.slice(0, h.length), h) ? t.slice(h.length) : "";
    // The heading is the whole title: a dash in it is the title's own ("PEP 8 – Style Guide for Python Code").
    if (!rest && same(t, h)) return t;
    // In brackets a site is a name of several words; a year or a kind ("(2019)", "(planet)") is the title's own.
    if (rest.length <= 60 && (/^\s+[-–—|·]\s+\S/.test(rest) || /^ \((?:[^()\s]+\s+){2,}[^()\s]+\)$/.test(rest))) return t.slice(0, h.length);
    // A wiki titled "page in Site" over a heading "Site page" (nLab).
    const wiki = t.match(/^(.+) in (\S+)$/);
    if (wiki && same(h, `${wiki[2]} ${wiki[1]}`)) return wiki[1]!;
  }
  const cut = t.match(/^(.+)\s+[-–—|·]\s+(.+)$/);
  if (!cut) return t;
  const [, first, last] = cut as unknown as [string, string, string];
  if (h1.some((h) => same(h, last)) && page.h2.map(flat).some((h) => same(h, first))) return first;
  const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const name = letters(last);
  const host = (URL.parse(page.url)?.hostname ?? "").split(".").slice(0, -1).filter((l) => l.length >= 5 && l !== "www");
  // The address names the site when the last part is that name, a word or two around it at most ("Project
  // Gutenberg" at gutenberg.org): a part that only mentions it ("Create a Stripe customer") is the title's.
  const named = (l: string) => name === l || ((name.startsWith(l) || name.endsWith(l)) && name.length <= l.length + 12) || (name.length >= 5 && (l.startsWith(name) || l.endsWith(name)));
  return name && ((page.site && letters(page.site) === name) || host.some(named)) ? first : t;
}

/** What a page shows and says of itself that tells a title from its site: read before the reader changes the page. */
function names(document: Document, url: string) {
  const texts = (tag: string) => [...document.querySelectorAll(tag)].map((h) => h.textContent ?? "");
  return { h1: texts("h1"), h2: texts("h2"), site: document.querySelector('meta[property="og:site_name"]')?.getAttribute("content") ?? undefined, url };
}

/** Some episode pages put the linked homepage masthead in the title. Use the nearest heading
 *  before the player when that is all the title says. */
export function episodeHeading(html: string, url: string, title: string): string {
  const { document } = parseHTML(html);
  const masthead = document.querySelector("h1");
  if (!masthead) return title;
  const name = masthead.textContent?.replace(/\s+/g, " ").trim();
  const home = masthead.querySelector("a[href]")?.getAttribute("href");
  if (!name || title.trim().replace(/\s*[-–—|·]$/, "") !== name || !home || URL.parse(home, url)?.href !== new URL("/", url).href) return title;
  const audio = document.querySelector("audio");
  if (!audio) return title;
  for (const el of [...document.querySelectorAll("h1, h2")].reverse()) {
    if (el === masthead) break;
    if (!(audio.compareDocumentPosition(el) & 2 /* DOCUMENT_POSITION_PRECEDING */)) continue;
    const heading = el.textContent?.replace(/\s+/g, " ").trim();
    if (heading) return heading;
  }
  return title;
}

/** A post the page keeps in a script template for its own script to draw (Google's blogs) is the article: as
 *  sent, only the comments under it were text, and they were saved in its place (F1362). Where an
 *  article's body is nothing but such a template, the template becomes the markup it holds, and the copy beside
 *  it for browsers without scripts goes, or the post would be said twice. A template beside real text (a share
 *  box's) is left alone. */
/** A heading whose section number sits in its own element tight against the words (`<span class="tag">1–1</span>Introduction`,
 *  spaced apart only by the site's CSS: the Feynman Lectures) gets the space the page shows. Only a number: any
 *  other tight element is part of the word. */
function headingNumbers(doc: Document): void {
  for (const h of Array.from(doc.querySelectorAll("h1, h2, h3, h4, h5, h6"))) {
    const tag = h.firstElementChild;
    const next = tag?.nextSibling;
    if (!tag || !next || next.nodeType !== 3 || !/^\p{L}/u.test(next.textContent ?? "")) continue;
    const number = (tag.textContent ?? "").trim();
    if (/^\d+(?:[.–-]\d+)*\.?$/.test(number) && (h.textContent ?? "").trimStart().startsWith(number)) next.textContent = ` ${next.textContent}`;
  }
}

function templatePost(doc: Document): void {
  for (const t of doc.querySelectorAll('[itemprop="articleBody"] script[type="text/template"]')) {
    const body = t.closest('[itemprop="articleBody"]')!.cloneNode(true) as Element;
    for (const el of body.querySelectorAll("script, noscript, style")) el.remove();
    if ((body.textContent ?? "").trim().length > 200 || (t.textContent ?? "").trim().length < 200) continue;
    for (const twin of Array.from(t.parentElement?.children ?? [])) if (twin.tagName === "NOSCRIPT") twin.remove();
    t.outerHTML = t.textContent ?? "";
  }
}

// Defuddle → Markdown. Fallback: Readability text as paragraphs.
// linkedom instead of jsdom: jsdom 30's selector engine rejects Defuddle's long selectors.
/** A paper's authors from LaTeXML's markup (arXiv's HTML papers): each `.ltx_personname`'s own text,
 *  before its footnote marks and affiliations. "A", "A and B", or "A et al." past two. */
function paperAuthors(doc: Document): string | undefined {
  const names = [...doc.querySelectorAll(".ltx_authors .ltx_personname")]
    .map((el) => [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent?.trim())?.textContent?.replace(/[\s∗*†‡]+$/u, "").replace(/\s+/g, " ").trim())
    .filter((n): n is string => !!n && /\p{L}/u.test(n));
  if (!names.length) return undefined;
  return names.length === 1 ? names[0] : names.length === 2 ? names.join(" and ") : `${names[0]} et al.`;
}

/** A figure's picture that is a link (to its larger file; on Wikipedia, to the page about the file) is a picture in
 *  the text: a click opens it large (D143) and a box drawn on it makes an exercise, where the link would have left
 *  for the browser. The extractor took the link off itself until 0.19.13. A linked picture in a line of text is a
 *  link he follows and stays one. */
function figureLinks(doc: Document) {
  for (const a of doc.querySelectorAll("figure a[href], a.mw-file-description")) {
    if (a.querySelector("img") && !a.textContent?.trim() && !a.closest("figcaption")) a.replaceWith(...a.childNodes);
  }
}

/** A heading on two lines is one heading: the extractor joined the lines with nothing between ("Headtwo"). */
function headingBreaks(doc: Document) {
  for (const br of doc.querySelectorAll("h1 br, h2 br, h3 br, h4 br, h5 br, h6 br")) br.replaceWith(" ");
}

/** Wikipedia's formulas as the TeX their authors wrote (each one's annotation), not TeX rebuilt from
 *  its MathML, which comes out as `\left(\right. log \left(t\right)`. */
function wikiMath(doc: Document) {
  for (const el of doc.querySelectorAll(".mwe-math-element")) {
    let raw = el.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? el.querySelector("img")?.getAttribute("alt") ?? "";
    // Today's pages carry a <math> formula's source in the element's own data (`body.extsrc`);
    // a <chem> one's source there lacks its \ce{}, so it keeps its annotation.
    try {
      const mw = JSON.parse(el.getAttribute("data-mw") ?? "{}") as { name?: string; body?: { extsrc?: string } };
      if (mw.name === "math" && mw.body?.extsrc) raw = mw.body.extsrc;
    } catch { /* not Wikipedia's data after all */ }
    raw = raw.trim();
    const wrapped = raw.match(/^\{\\displaystyle\s*([\s\S]*)\}$/)?.[1];
    // Only when that last brace closes the wrapper: `{\displaystyle a}{b}` is two groups.
    const tex = (wrapped !== undefined && balanced(wrapped) ? wrapped : raw).trim();
    if (!tex) continue;
    const math = doc.createElement("span");
    const block =
      el.classList.contains("mwe-math-element-block") ||
      el.getAttribute("display") === "block" ||
      !!el.querySelector('math[display="block"], img.mwe-math-fallback-image-display');
    math.className = block ? "math math-display" : "math math-inline";
    math.setAttribute("data-latex", tex);
    // With text in it, a formula that is the only thing in its line (Wikipedia indents display ones) stays.
    math.textContent = tex;
    el.replaceWith(math);
  }
}

/** Pandoc's and Quarto's formulas (`<span class="math inline">`, `math display`), whose TeX is the span's text,
 *  with or without MathJax's `\(…\)` and `\[…\]`, in the shape the converter reads as math (the Annotated
 *  Transformer came in as raw TeX: simulated learner run, 2026-11-26). */
function pandocMath(doc: Document) {
  for (const el of doc.querySelectorAll("span.math.inline, span.math.display")) {
    // Drawn already (a page saved from a tab after MathJax or KaTeX ran): its TeX is the annotation, if it kept one.
    const drawn = el.children.length > 0;
    const raw = ((drawn ? el.querySelector('annotation[encoding="application/x-tex"]')?.textContent : el.textContent) ?? "").trim();
    const tex = (raw.match(/^\\\(([\s\S]*)\\\)$/)?.[1] ?? raw.match(/^\\\[([\s\S]*)\\\]$/)?.[1] ?? raw).trim();
    if (!tex) continue;
    const math = doc.createElement("span");
    math.className = el.classList.contains("display") ? "math math-display" : "math math-inline";
    math.setAttribute("data-latex", tex);
    math.textContent = tex;
    el.replaceWith(math);
  }
}

/** Whether every brace in a TeX string closes one opened before it. */
function balanced(tex: string): boolean {
  let depth = 0;
  for (const m of tex.matchAll(/\\.|[{}]/g)) {
    if (m[0] === "{") depth++;
    else if (m[0] === "}" && --depth < 0) return false;
  }
  return depth === 0;
}

/** Text as one Markdown paragraph that says what it says: no heading, list or quote from its first mark. */
const paragraph = (s: string) =>
  escapeMarkdown(s.replace(/\s+/g, " ").trim()).replace(/^(\d+)([.)])/, "$1\\$2").replace(/^([#>+=-])/, "\\$1");

/** A Speaker Deck talk as its slides, the way PowerPoint's come in: each slide's picture, then its
 *  words from the page's transcript (the site's reader keeps its other decks instead). A talk with
 *  no transcript is refused with how to get its slides. */
function speakerDeck(html: string, url: string): WebDoc | undefined {
  if (!/^https?:\/\/(?:www\.)?speakerdeck\.com\/[^/]+\/[^/?#]+/.test(url)) return undefined;
  const doc = parseHTML(html).document as unknown as Document;
  let talk: { name?: string; description?: string; datePublished?: string; author?: { name?: string } } | undefined;
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const ld = JSON.parse(s.textContent ?? "") as typeof talk & { "@type"?: string };
      if (ld?.["@type"] === "PresentationDigitalDocument") talk = ld;
    } catch { /* another script's data */ }
  }
  if (!talk) return undefined; // a profile or a list of talks
  const slides = [...doc.querySelectorAll("#transcript .slide-transcript")];
  if (!slides.length) throw new Error("Speaker Deck hasn't shared this talk's slide text. Download its PDF from the talk's page (the download button under the slides), then add that file.");
  const parts = talk.description?.trim() ? [paragraph(talk.description)] : [];
  slides.forEach((s, i) => {
    const n = i + 1;
    const image = s.querySelector("a[href]")?.getAttribute("href")?.match(/^https:\/\/[^\s()]+$/)?.[0];
    // Its words come in two parts, the title link and the rest, kept apart so they never run together.
    const head = s.querySelector("h3");
    const first = head?.textContent ?? "";
    head?.remove();
    const words = paragraph(`${first} ${s.textContent ?? ""}`);
    parts.push(`<!-- slide ${n} -->`, `## Slide ${n}`, ...(image ? [`![Slide ${n}](${image})`] : []), ...(words ? [words] : []));
  });
  const title = talk.name?.trim() || doc.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() || url;
  return { title, author: cleanAuthor(talk.author?.name), published: cleanDate(talk.datePublished), markdown: parts.join("\n\n") + "\n" };
}

/** Pages of a Discourse topic read, 20 replies each; past them (or a page that won't load) the doc
 *  says where the rest are. */
const DISCOURSE_PAGES = 25;

/** A Discourse topic (a course's, a tool's or a community's forum) as a Hacker News thread comes in:
 *  the first post as the text, then every reply under its author and date, page after page. The page
 *  lays them out for search engines with no names a reader keeps, beside like counts and lists of
 *  linked topics. Returns the first post's author. */
async function discourse(doc: Document, url: string): Promise<string | undefined> {
  if (!/^Discourse\b/.test(doc.querySelector('meta[name="generator"]')?.getAttribute("content") ?? "")) return undefined;
  const postsOf = (d: Document) => [...d.querySelectorAll(".crawler-post")].filter((p) => p.querySelector(".post"));
  const posts = postsOf(doc);
  if (!posts.length) return undefined;
  const topic = (doc.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? url).replace(/\?.*$/, "");
  const position = (p: Element) => p.querySelector('[itemprop="position"]')?.textContent?.trim();
  if (position(posts[0]!) !== "1") throw new Error(`That link opens partway through the topic. Add the topic from its start instead: ${topic}`);
  let next = doc.querySelector('link[rel="next"]')?.getAttribute("href");
  for (let pages = 1; next && pages < DISCOURSE_PAGES; pages++) {
    const res = await fetch(new URL(next, url).href, { headers: { "user-agent": "Mozilla/5.0 (Macintosh)" }, signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (!res?.ok) break;
    const page = parseHTML(await res.text()).document as unknown as Document;
    const seen = new Set(posts.map(position));
    posts.push(...postsOf(page).filter((p) => !seen.has(position(p))));
    next = page.querySelector('link[rel="next"]')?.getAttribute("href");
  }
  const el = (tag: string, text?: string) => Object.assign(doc.createElement(tag), text === undefined ? {} : { textContent: text });
  const name = (p: Element) => p.querySelector('[itemprop="author"] [itemprop="name"]')?.textContent?.trim() ?? "";
  const article = el("article");
  article.append(el("h1", doc.querySelector('meta[property="og:title"]')?.getAttribute("content") ?? doc.title));
  posts.forEach((p, i) => {
    const body = p.querySelector(".post")!;
    const own = body.ownerDocument;
    const mk = (tag: string, text?: string) => Object.assign(own.createElement(tag), text === undefined ? {} : { textContent: text });
    const link = (text: string, href: string) => Object.assign(mk("a", text), { href });
    // An image's file name and size under it, and avatars, are the forum's chrome.
    for (const x of body.querySelectorAll(".lightbox-wrapper .meta, img.avatar, .quote-controls")) x.remove();
    // A picture's wrapper is a block only for the forum's viewer: as a block, a picture under a list item's words
    // became a paragraph of its own and spread the whole list out.
    for (const w of body.querySelectorAll("li div.lightbox-wrapper")) w.replaceWith(...w.childNodes);
    // A date as its reader sees it (the page holds it in a form Defuddle drops).
    for (const d of body.querySelectorAll(".discourse-local-date")) d.replaceWith(d.getAttribute("data-email-preview") ?? d.textContent ?? "");
    // A quoted post under the name of who wrote it, linked when it is from elsewhere.
    for (const q of body.querySelectorAll("aside.quote")) {
      const quote = q.querySelector("blockquote") ?? mk("blockquote");
      const who = q.getAttribute("data-username");
      const from = q.querySelector(".title a[href]");
      if (who) {
        const line = mk("p");
        line.append(from ? link(who, from.getAttribute("href")!) : who, ":");
        quote.prepend(line);
      }
      q.replaceWith(quote);
    }
    // A pasted link's preview, as the link under its title.
    for (const o of body.querySelectorAll("aside.onebox")) {
      const href = o.getAttribute("data-onebox-src") ?? o.querySelector("a[href]")?.getAttribute("href");
      const line = mk("p");
      if (href) line.append(link(o.querySelector("h3")?.textContent?.trim() || href, href));
      o.replaceWith(line);
    }
    if (i === 0) return void article.insertAdjacentHTML("beforeend", body.innerHTML + (posts.length > 1 ? "<hr><h2>Comments</h2>" : ""));
    const reply = mk("blockquote");
    const head = mk("p");
    const who = name(p);
    const date = p.querySelector("time")?.getAttribute("datetime")?.slice(0, 10);
    const n = position(p);
    if (who) head.append(mk("strong", who));
    if (date) head.append(who ? " · " : "", n ? link(date, `${topic}/${n}`) : date);
    if (head.childNodes.length) reply.append(head);
    reply.append(...body.childNodes);
    article.insertAdjacentHTML("beforeend", reply.outerHTML);
  });
  if (next) {
    const rest = el("p", "Later replies aren't here: ");
    rest.append(Object.assign(el("a", "read them on the forum"), { href: new URL(next, url).href }));
    article.append(rest);
  }
  doc.body.replaceChildren(article);
  // Discourse names are letters, digits, dots, dashes and underscores, in any script.
  const op = name(posts[0]!);
  return /^[\p{L}\p{N}_.-]{1,60}$/u.test(op) ? op : undefined;
}

/** A Stack Exchange question (Stack Overflow, Super User, Math…) as a Discourse topic comes in: the question as the
 *  text, then every answer on the page under its author, with its votes, whether it was accepted and its date (F2195).
 *  The reader kept about one answer in ten and the vote counts and badge tallies around them. Comments stay on the
 *  site. Returns the asker's name. */
function stackExchange(doc: Document, url: string): string | undefined {
  const question = doc.querySelector(".question[data-questionid]");
  const answers = [...doc.querySelectorAll(".answer[data-answerid]")];
  if (!question || !doc.querySelector("#answers")) return undefined;
  const mk = (tag: string, text?: string) => Object.assign(doc.createElement(tag), text === undefined ? {} : { textContent: text });
  const bodyOf = (post: Element) => {
    const body = post.querySelector(".js-post-body") ?? mk("div");
    for (const x of body.querySelectorAll("aside.post-notice")) x.remove();
    return body;
  };
  // A post's last signature is who wrote it and when; one before it, who edited it last.
  const dateOf = (post: Element) => [...post.querySelectorAll(".post-signature .relativetime[title]")].pop()?.getAttribute("title") ?? undefined;
  const site = doc.querySelector('meta[property="og:site_name"]')?.getAttribute("content")?.trim() || new URL(url).host;
  const article = mk("article");
  article.append(mk("h1", doc.querySelector("#question-header h1")?.textContent?.trim() ?? doc.title));
  article.append(...bodyOf(question).childNodes);
  for (const a of answers) {
    const body = bodyOf(a);
    // An answer's own headings sit under its name, its highest one level down.
    const heads = [...body.querySelectorAll("h1, h2, h3, h4, h5, h6")];
    const down = 3 - Math.min(3, ...heads.map((h) => Number(h.tagName[1])));
    for (const h of down ? heads : []) {
      const under = mk(`h${Math.min(6, Number(h.tagName[1]) + down)}`);
      under.append(...h.childNodes);
      h.replaceWith(under);
    }
    const who = a.getAttribute("data-author-username")?.trim();
    article.append(mk("h2", who ? `Answer by ${who}` : "Answer"));
    const line = mk("p");
    const score = a.getAttribute("data-score");
    const date = dateOf(a)?.slice(0, 10);
    const said = [score && `${score} vote${score === "1" ? "" : "s"}`, a.classList.contains("accepted-answer") && "accepted"].filter(Boolean).join(" · ");
    line.append(said);
    if (date) line.append(said ? " · " : "", Object.assign(mk("a", date), { href: new URL(`/a/${a.getAttribute("data-answerid")}`, url).href }));
    if (line.textContent) article.append(line);
    article.append(...body.childNodes);
  }
  const next = doc.querySelector('#answers .s-pagination a[rel="next"]')?.getAttribute("href");
  if (next) {
    const rest = mk("p", "Later answers aren't here: ");
    rest.append(Object.assign(mk("a", `read them on ${site}`), { href: new URL(next, url).href }));
    article.append(rest);
  }
  // When it was asked: the page says it only beside the title and under the question, where no reader looks.
  const asked = dateOf(question)?.replace(" ", "T").match(/^[\dT:.Z-]+$/)?.[0];
  if (asked) doc.head?.insertAdjacentHTML("beforeend", `<meta property="article:published_time" content="${asked}">`);
  doc.body.replaceChildren(article);
  return question.getAttribute("data-author-username")?.trim() || undefined;
}

/** A PubMed Central article's head (F2196): the journal's name is a button that opens a menu, which the reader
 *  drops, so the citation began ". 2023 Aug 24;…"; each author's raised marks point to affiliations the page keeps
 *  folded away, so they go with the buttons that unfold them. */
function pubMedCentral(doc: Document) {
  for (const b of doc.querySelectorAll(".pmc-layout__citation .display-inline-block")) b.replaceWith(b.textContent?.trim() ?? "");
  for (const m of doc.querySelectorAll(".front-matter .cg sup, .front-matter .d-buttons")) m.remove();
}

const RAISED: Record<string, string> = { sup: "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁼⁽⁾ⁿⁱ", sub: "₀₁₂₃₄₅₆₇₈₉₊₋₋₌₍₎" };
const PLAIN = "0123456789+−-=()ni";
/** Raised and lowered text the reader can show: it shows no raw HTML, so `10<sup>−4</sup>` read "10−4" and
 *  `H<sub>2</sub>O` "H2O". Digits and signs take their raised or lowered letters, as a PDF's powers do (D121); an
 *  ordinal's letters (1<sup>st</sup>) and a line of small print (`<sub>1. This code was…</sub>`) are plain text.
 *  A note's mark (a link, or the target of one) is left to the footnote readers. */
function raisedText(doc: Document) {
  const french = /^fr\b/i.test(doc.documentElement.getAttribute("lang") ?? "");
  for (const el of [...doc.querySelectorAll("sup, sub")]) {
    // Wikipedia's inline notices ("[neutrality is disputed]") are the site's, which the reader takes out.
    if (el.closest("math, pre, code, .noprint")) continue;
    const t = (el.textContent ?? "").trim();
    const before = el.previousSibling?.textContent ?? "";
    // Small print, links and all: never one set right against a word, a long power (2<sup>n log n + 1</sup>).
    if (/\s/.test(t) && t.length > 12 && !/\S$/.test(before)) {
      el.replaceWith(...el.childNodes);
      continue;
    }
    if (!t || el.closest("a") || el.querySelector("a, [id], sup, sub, img") || el.id) continue;
    const kind = el.tagName.toLowerCase() as "sup" | "sub";
    const letters = [...t].map((c) => PLAIN.indexOf(c));
    const mapped = (kind === "sub" ? letters.every((i) => i >= 0 && i < 16) : letters.every((i) => i >= 0)) && t.length <= 12;
    if (mapped) el.replaceWith(doc.createTextNode([...t].map((_, i) => RAISED[kind]![letters[i]!]).join("")));
    // "2e" is second only in French: elsewhere 2<sup>e</sup> is a power.
    else if (/^(?:st|nd|rd|th|er|re|e|ème)$/.test(t) && (t !== "e" || french) && /\d$/.test(before)) el.replaceWith(...el.childNodes);
  }
}

/** A Hacker News thread as Defuddle's reader for it expects: names marked `.hnuser` (HN dropped the
 *  class, so every comment read as "[deleted]"), and no site after the title ("(example.com)").
 *  Returns the poster's name. */
function hackerNews(doc: Document, url: string): string | undefined {
  if (!/^https?:\/\/news\.ycombinator\.com\//.test(url)) return undefined;
  for (const a of doc.querySelectorAll('.comhead a[href^="user?id="], .subline a[href^="user?id="]')) a.classList.add("hnuser");
  for (const s of doc.querySelectorAll(".titleline .sitebit")) s.remove();
  // Only a thread has one poster: a list of stories has one per row. HN names are 2 to 15 of these.
  const name = /\/item\?id=/.test(url) ? doc.querySelector(".subline .hnuser")?.textContent?.trim() : undefined;
  return name && /^[\w-]{2,15}$/.test(name) ? name : undefined;
}

/** `min`: the fewest characters a page's article holds before the plain reader is tried instead; a
 *  paste is all content, however short. */
export async function htmlToDoc(html: string, url: string, min = 200): Promise<WebDoc> {
  // Defuddle deletes every zero-width joiner, which splits a joined emoji (👩🏽‍🔬 into 👩🏽🔬) and some Indic
  // letters: held as a private-use letter through it, then put back (Codex sweep 4).
  // Ruby flattened first, as in a Markdown file: Defuddle spaced its reading off, 東京 （ とうきょう ）.
  html = flattenRuby(html);
  if (!html.includes(ZWJ)) return readHtml(html, url, min);
  const d = await readHtml(html.replaceAll(ZWJ, HELD_ZWJ), url, min);
  const back = (t: string | undefined) => t?.replaceAll(HELD_ZWJ, ZWJ);
  return { ...d, title: back(d.title)!, author: back(d.author), markdown: back(d.markdown)! };
}
const ZWJ = "\u200d";
const HELD_ZWJ = "\uf8f0";

/** A Claude Academy lesson's video card: its line of title and length and its Summary/Transcript
 *  switch belong to the player, which the reader draws itself; the video's summary is the lesson's text. */
function videoCards(doc: Document) {
  for (const card of doc.querySelectorAll("[data-living-video]")) {
    card.querySelector('[role="radiogroup"]')?.remove();
    const title = card.getAttribute("data-title");
    if (title) [...card.querySelectorAll("p")].find((p) => p.textContent?.startsWith(title))?.remove();
  }
}

/** A tweet Substack embeds in a post is one link wrapped round its avatar, name, text, quoted tweet, date and
 *  "2 Reposts · 10 Likes" (F955): read as a link, the post's quote came in as a feed of likes. It becomes a quote
 *  of who said what, its pictures, the tweet it quotes, and its date linked to the tweet. Avatars and counts go. */
function embeddedTweets(doc: Document) {
  const tok = (el: Element, prefix: string) => (el.getAttribute("class") ?? "").split(/\s+/).some((c) => c.startsWith(prefix));
  const mk = (tag: string, text?: string) => Object.assign(doc.createElement(tag), text === undefined ? {} : { textContent: text });
  // One tweet's own parts, not those of the tweet it quotes (in `.elevatedTheme-…`).
  const own = (root: Element, sel: string) => [...root.querySelectorAll(sel)].filter((e) => !e.parentElement?.closest('[class*="elevatedTheme"]') || root.closest('[class*="elevatedTheme"]'));
  const quote = (root: Element) => {
    const q = mk("blockquote");
    const name = own(root, "span").find((s) => tok(s, "weight-semibold"));
    const handle = name?.nextElementSibling?.textContent?.replace(/\s+/g, "").replace(/^@?/, "@");
    if (name) q.append(mk("p", `${name.textContent?.trim()}${handle && handle !== "@" ? ` (${handle})` : ""}`));
    for (const t of own(root, "div").filter((d) => tok(d, "text-"))) for (const para of (t.textContent ?? "").split(/\n\s*\n/)) if (para.trim()) q.append(mk("p", para.trim()));
    // Its pictures: the avatars sit in round boxes beside the name.
    for (const img of own(root, "img").filter((i) => !i.closest('[class*="borderRadius-full"]'))) {
      const src = img.getAttribute("src");
      if (src) q.append(Object.assign(mk("img"), { src, alt: img.getAttribute("alt") ?? "" }));
    }
    return q;
  };
  for (const a of [...doc.querySelectorAll('a[data-component-name="Twitter2ToDOM"]')]) {
    const card = a.querySelector('[class*="twitter-embed"]') ?? a;
    const q = quote(card);
    const inner = card.querySelector('[class*="elevatedTheme"]');
    if (inner) q.append(quote(inner));
    const when = [...card.querySelectorAll("span")].map((s) => s.textContent?.trim() ?? "").find((t) => /\d{1,2}:\d{2}\s*[AP]M\s*·/.test(t));
    const href = a.getAttribute("href");
    if (href) {
      const p = mk("p");
      p.append(Object.assign(mk("a", when || href), { href }));
      q.append(p);
    }
    a.replaceWith(q);
  }
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MON = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const DAY = "(\\d{1,2})(?:st|nd|rd|th)?";
const SHOWN: [RegExp, (m: RegExpMatchArray) => [string, string, string?]][] = [
  [/\b(\d{4})-(\d{2})-(\d{2})\b/, (m) => [m[1]!, m[2]!, m[3]]],
  [new RegExp(`\\b${DAY}\\s+${MON},?\\s+(\\d{4})\\b`, "i"), (m) => [m[3]!, m[2]!, m[1]]],
  [new RegExp(`\\b${MON}\\s+${DAY},?\\s+(\\d{4})\\b`, "i"), (m) => [m[3]!, m[1]!, m[2]]],
  // Year first, as a journal's own tag writes it (PubMed Central's "2023 Aug 24").
  [new RegExp(`\\b(\\d{4})\\s+${MON}\\s+${DAY}\\b`, "i"), (m) => [m[1]!, m[2]!, m[3]]],
  [new RegExp(`^\\s*${MON},?\\s+(\\d{4})\\s*$`, "i"), (m) => [m[2]!, m[1]!]],
  [/^\s*(\d{4})-(\d{2})\s*$/, (m) => [m[1]!, m[2]!]],
];

/** The date a page shows under its title when its metadata names none (paulgraham.com's "July 2023", LessWrong's
 *  "6th Aug 2021", Distill's byline, ai-2027.com's "Published April 3rd 2025"): read before the extractor, which
 *  drops such lines as the page's. Only a short line between the title and the first paragraph of prose counts, so
 *  a date the text talks about never becomes the page's. A month and year is kept as just that ("2023-07"). */
export function shownDate(document: Document): string | undefined {
  // The scholarly and Dublin Core tags (gwern.net, journals) say it where the extractor doesn't look.
  for (const name of ["citation_publication_date", "citation_date", "dc.date.issued", "dcterms.issued", "dc.date"]) {
    const v = document.querySelector(`meta[name="${name}" i]`)?.getAttribute("content");
    const iso = v && dateIn(v);
    if (iso) return iso;
  }
  const all = Array.from(document.body?.querySelectorAll("*") ?? []);
  const away = (el: Element) => !!el.closest("nav, script, style, svg, aside, footer, header:not(article header), [class*=comment i]");
  const short = (t: string) => t.split(" ").length <= 12;
  const ownText = (el: Element) => Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => (n.textContent ?? "").replace(/\s+/g, " ").trim());
  const isProse = (t: string) => !short(t) && /[.?!]/.test(t);
  // From the title, or with no title from the block that holds the first prose (paulgraham.com's text runs on in
  // one element, its date first), so a site's banner never gives a page its date.
  const h1 = document.querySelector("article h1, main h1") ?? document.querySelector("h1");
  const first = h1 ? undefined : all.find((el) => !away(el) && ((el.matches("p") && isProse((el.textContent ?? "").replace(/\s+/g, " ").trim())) || ownText(el).some(isProse)));
  const start = h1 ?? (first && (ownText(first).some(isProse) ? first : first.parentElement));
  if (!start) return undefined;
  // A table above the text is data, not a byline, unless the text itself is laid out in that table.
  const table = start.closest("table");
  for (const el of all.slice(all.indexOf(start) + (h1 ? 1 : 0))) {
    // A title figure's caption (Distill's) is not yet the text.
    if (away(el) || el.closest("figure") || (el.closest("table") && el.closest("table") !== table)) continue;
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    if (el !== start && el.matches("p") && isProse(text)) break;
    const own = ownText(el);
    const prose = own.findIndex(isProse);
    for (const t of [el.matches("time[datetime]") ? el.getAttribute("datetime")! : "", short(text) ? text : "", ...(prose < 0 ? own : own.slice(0, prose))]) {
      const iso = t && short(t) ? dateIn(t) : undefined;
      if (iso) return iso;
    }
    if (prose >= 0) break;
  }
  if (!h1) return undefined;
  // A line that says it is the date ("Published April 3rd 2025"; ai-2027.com's sits under its introduction): only in
  // the title's own part, before the next heading and inside its article, never in a list of other posts.
  const article = h1.closest("article");
  const after = all.slice(all.indexOf(h1) + 1);
  const next = after.findIndex((el) => el.matches("h2"));
  for (const el of next < 0 ? after : after.slice(0, next)) {
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    if (away(el) || (article && !article.contains(el)) || !/^(published|posted|written|dated)\b/i.test(text) || !short(text)) continue;
    const iso = dateIn(text);
    if (iso) return iso;
  }
  return undefined;
}

/** The first date in a short line, as ISO: a day, or a month and year when that is all it says. */
function dateIn(text: string): string | undefined {
  for (const [re, parts] of SHOWN) {
    const m = text.match(re);
    if (!m) continue;
    const [y, mo, d] = parts(m);
    const month = /^\d+$/.test(mo) ? Number(mo) : MONTHS.indexOf(mo.slice(0, 3).toLowerCase()) + 1;
    const day = d === undefined ? undefined : Number(d);
    // A day the month doesn't have ("February 31") is no date: Date.parse would roll it into March.
    const real = new Date(Date.UTC(Number(y), month - 1, day ?? 1));
    if (month < 1 || month > 12 || real.getUTCMonth() !== month - 1 || real.getUTCDate() !== (day ?? 1)) continue;
    const iso = `${y}-${String(month).padStart(2, "0")}${day === undefined ? "" : `-${String(day).padStart(2, "0")}`}`;
    if (Date.parse(iso) > Date.now()) continue;
    return iso;
  }
  return undefined;
}

// SVG's own mixed-case names, which an HTML parser lowercases: a saved drawing needs them back to draw.
const SVG_NAMES = ["altGlyph", "animateMotion", "animateTransform", "clipPath", "feBlend", "feColorMatrix", "feComponentTransfer", "feComposite", "feConvolveMatrix", "feDiffuseLighting", "feDisplacementMap", "feDistantLight", "feDropShadow", "feFlood", "feFuncA", "feFuncB", "feFuncG", "feFuncR", "feGaussianBlur", "feImage", "feMerge", "feMergeNode", "feMorphology", "feOffset", "fePointLight", "feSpecularLighting", "feSpotLight", "feTile", "feTurbulence", "foreignObject", "linearGradient", "radialGradient", "textPath"];
const SVG_NAME = new RegExp(`(</?)(${SVG_NAMES.join("|")})(?=[\\s/>])`, "gi");
const SVG_CASE = new Map(SVG_NAMES.map((n) => [n.toLowerCase(), n]));

/** A drawing set in the page as `<svg>` is a picture of the text, saved beside it like any image; an icon (small,
 *  hidden from screen readers, or inside a link or button) is the page's decoration and goes. The extractor would
 *  otherwise leave the drawing's markup in the text (ai-2027.com's charts, Quanta's logo). A frame with no web page
 *  of its own (`about:blank`, MDN's live samples drawn by a script) goes too. Returns the drawings, to save.
 *  A drawing styled by the page's stylesheet is saved without it, so its colors can differ from the page's. */
function drawings(document: Document, url: string, spent: number): Asset[] {
  const assets: Asset[] = [];
  let total = spent;
  const web = (v: string | null) => {
    try {
      return !!v && /^https?:$/.test(new URL(v, url).protocol);
    } catch {
      return false;
    }
  };
  for (const f of Array.from(document.querySelectorAll("iframe"))) {
    const src = [f.getAttribute("src"), f.getAttribute("data-src")].find(web);
    if (!src) f.remove();
    else f.setAttribute("src", new URL(src, url).href);
  }
  for (const svg of Array.from(document.querySelectorAll("svg"))) {
    if (!svg.isConnected || svg.parentElement?.closest("svg, math") || svg.closest("math, mjx-container, .katex, .MathJax")) continue;
    const box = (svg.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
    const style = svg.getAttribute("style") ?? "";
    const size = (a: string, i: number) => parseFloat(svg.getAttribute(a) ?? "") || parseFloat(style.match(new RegExp(`(?:^|;)\\s*${a}\\s*:\\s*([\\d.]+)px`))?.[1] ?? "") || box[i] || 0;
    const w = size("width", 2), h = size("height", 3);
    // A drawing a script has yet to fill, or a hidden sheet of shapes for others to use, shows nothing.
    const empty = !svg.querySelector("path, rect, circle, line, polyline, polygon, ellipse, text, image, use") || /display\s*:\s*none/.test(style);
    // A drawing with no words and no size of its own, only the one the page's style gives it (an arrow laid over a
    // figure, a pictogram drawn in a 100-unit box), is the page's decoration. A chart labels what it draws, and an
    // exported figure (matplotlib, Inkscape) states its size.
    const labeled = Array.from(svg.querySelectorAll("text, foreignObject")).some((t) => /\p{L}|\d/u.test(t.textContent ?? ""));
    const stated = (a: string) => parseFloat(svg.getAttribute(a) ?? "") || parseFloat(style.match(new RegExp(`(?:^|;)\\s*${a}\\s*:\\s*([\\d.]+)px`))?.[1] ?? "");
    const icon = empty || (!labeled && !(stated("width") && stated("height"))) || (w && w <= 48) || (h && h <= 48) || svg.closest("a, button, label, [role=button]") || /^(true|presentation|none)$/.test(svg.getAttribute("aria-hidden") ?? svg.getAttribute("role") ?? "") || /icon/i.test(svg.getAttribute("class") ?? "");
    if (!icon && !svg.getAttribute("xmlns")) svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const xml = svg.outerHTML.replace(SVG_NAME, (_, open: string, name: string) => open + SVG_CASE.get(name.toLowerCase())).replace(/<(br|hr|img|input|wbr)\b([^>]*?)\/?>/gi, "<$1$2/>");
    const data = new TextEncoder().encode(xml);
    if (icon || data.length > MAX_IMAGE || total + data.length > MAX_TOTAL) {
      svg.remove();
      continue;
    }
    total += data.length;
    const asset = { name: assetName(data, "svg"), data };
    assets.push(asset);
    const img = document.createElement("img");
    img.setAttribute("alt", (svg.querySelector("title")?.textContent ?? svg.getAttribute("aria-label") ?? "").trim());
    img.setAttribute("src", HELD + asset.name);
    svg.replaceWith(img);
  }
  return assets;
}

/** A page that is plain text in `<pre>` (an RFC at rfc-editor.org, a mailing list's archive, an old manual): no
 *  reader finds prose in it, so it was refused as "almost no text". It is read as the plain text it is. */
function prePage(html: string, url: string): WebDoc | undefined {
  if (!/<pre\b/i.test(html)) return undefined;
  const { document } = parseHTML(html);
  const pres = [...document.querySelectorAll("pre")].filter((p) => !p.parentElement?.closest("pre"));
  const inPre = pres.reduce((n, p) => n + (p.textContent ?? "").trim().length, 0);
  // The whole page's text: a page whose markup the parser reads oddly has a body with none of it (react.dev).
  const all = Math.max(document.body?.textContent?.trim().length ?? 0, document.documentElement?.textContent?.trim().length ?? 0);
  if (inPre < 1500 || inPre < all * 0.9) return undefined;
  // Each block is a page where the text is paged: its running head and foot go as a text file's do.
  const plain = plainText(pres.map((p) => p.textContent ?? "").join(pres.length >= 4 ? "\f\n" : "\n\n"), escapeMarkdown);
  // Markdown shown as it is typed (a README in a <pre>) is for the page's own reader, as before.
  if (plain.markdown) return undefined;
  const title = document.querySelector("pre .h1")?.textContent ?? plain.title ?? document.querySelector("title")?.textContent;
  return { title: title?.replace(/\s+/g, " ").trim() || url, markdown: plain.body };
}

async function readHtml(html: string, url: string, min: number): Promise<WebDoc> {
  if (!html.trim()) throw new Error("This HTML file is empty. Open the page in your browser and save a fresh copy, or paste its text here.");
  // A chat shared from Claude, as the browser drew it.
  const chat = chatMarkdown(html);
  if (chat) return { title: chat.title || url, author: "Claude", published: chat.published, markdown: chat.markdown, chat: "claude" };
  // A Notion page as the browser drew it (added from the tab, or reimported from its copy).
  const notion = notionMarkdown(html, url);
  if (notion) {
    const title = parseHTML(html).document.querySelector("title")?.textContent?.trim();
    return { title: title || url, markdown: unlinkFileNames(notion) };
  }
  const deck = speakerDeck(html, url);
  const pre = prePage(html, url);
  if (pre) return pre;
  if (deck) return deck;
  const { document } = parseHTML(html);
  const sequence = html.includes("seq_contents") && courseSequence(document as unknown as Document, url);
  templatePost(document as unknown as Document);
  headingNumbers(document as unknown as Document);
  // A forum's thread, rebuilt for the reader; a link partway into one is refused, not read as the page.
  const poster = hackerNews(document as unknown as Document, url) ?? stackExchange(document as unknown as Document, url) ?? (await discourse(document as unknown as Document, url));
  // A byline only in the head's `<link rel="author" content="…">` (jaykmody.com), which the readers don't read (F162).
  const linked = document.querySelector('link[rel~="author"][content]')?.getAttribute("content") ?? undefined;
  try {
    // A printed book's page numbers set in its text (Project Gutenberg's `<span class="pagenum">{ix}</span>`): they
    // read as words mid-sentence and, where a chapter starts a page, as its heading.
    for (const n of document.querySelectorAll(".pagenum, .pageno, .page-number")) if (/^[[{(]?\s*(?:p(?:age|g)?\.?\s*)?[\divxlc]+\s*[\]})]?$/i.test(n.textContent?.trim() ?? "")) n.remove();
    videoLinks(document as unknown as Document, url);
    videoCards(document as unknown as Document);
    embeddedTweets(document as unknown as Document);
    flatTables(document as unknown as Document);
    plainNotes(document as unknown as Document);
    distillNotes(document as unknown as Document);
    footnoteLists(document as unknown as Document);
    crossRefs(document as unknown as Document);
    pubMedCentral(document as unknown as Document);
    raisedText(document as unknown as Document);
    inlineCustom(document as unknown as Document);
    sectionHeaders(document as unknown as Document);
    figureLinks(document as unknown as Document);
    headingBreaks(document as unknown as Document);
    wikiMath(document as unknown as Document);
    pandocMath(document as unknown as Document);
    // MathML's XML annotations are alternate representations. Defuddle can turn both into one formula.
    for (const annotation of document.querySelectorAll("math semantics > annotation-xml")) annotation.remove();
    for (const math of document.querySelectorAll("math")) joinMatrixTables(math as unknown as Element);
    const shown = shownDate(document as unknown as Document);
    const charts = await drawCharts(document as unknown as Document, html);
    charts.push(...drawings(document as unknown as Document, url, charts.reduce((n, a) => n + a.data.length, 0)));
    const named = names(document as unknown as Document, url);
    const paper = paperAuthors(document as unknown as Document);
    // linkedom's window is the real one where there is one (the iPhone's web view), and its
    // getComputedStyle throws on a parsed element: without a window Defuddle reads styles as it does on the Mac.
    // Defuddle takes out of the text the picture the page names as its share image (og:image), as a cover said
    // twice. Ore draws no cover apart from the text, so that left an article one picture short (real-use round 6:
    // one of four charts). The page's share image is named as none while Defuddle reads; a thumbnail reads the
    // HTML itself (`pageImage`).
    for (const m of document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"], meta[name="sailthru.image.full"]')) m.remove();
    document.head?.insertAdjacentHTML("afterbegin", '<meta property="og:image" content="https://ore.invalid/none">');
    Object.defineProperty(document, "defaultView", { value: null });
    // Every tab is part of a lesson, even short tabs that look like related links or a share footer.
    const keepTabs = sequence ? { contentSelector: "article", removeExactSelectors: false, removePartialSelectors: false, removeLowScoring: false, removeContentPatterns: false } : {};
    const r = await quiet(() => Defuddle(document as unknown as Document, url, { markdown: true, ...keepTabs }));
    const markdown = strayMarks(chartLinks(inlineMath(cellBreaks(htmlTables(r.content.trim())))));
    if (markdown.length > (sequence ? 0 : min)) {
      // Only the charts the article kept (one in a sidebar is gone with it).
      const assets = charts.filter((a) => markdown.includes(`assets/${a.name}`));
      return { ...(sequence && sequence.video ? { lessonVideo: sequence.video } : {}), title: siteless(r.title, named) || url, author: paper ?? poster ?? cleanAuthor(r.author) ?? cleanAuthor(linked), published: cleanDate(r.published) ?? shown, markdown: markdown + "\n", ...(assets.length ? { assets } : {}) };
    }
  } catch {
    // fall through to Readability
  }
  if (sequence) throw new Error("This course tab couldn’t be read. Open the lesson and add it from your browser.");
  let named: ReturnType<typeof names> | undefined;
  const r = (() => {
    try {
      const plain = parseHTML(html).document as unknown as Document;
      templatePost(plain);
      headingNumbers(plain);
      named = names(plain, url);
      return new Readability(plain).parse();
    }
    catch { return null; } // malformed input follows the same actionable no-text refusal
  })();
  if (!r?.textContent?.trim()) throw new Error(`Couldn’t find article text on ${new URL(url).host}: it may be built in the browser or need a sign-in. Open it in your browser and ${FROM_TAB}, or paste its text here instead.`);
  const paragraphs = r.textContent
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return { title: (r.title && named ? siteless(r.title, named) : r.title) || url, author: cleanAuthor(r.byline ?? undefined) ?? cleanAuthor(linked), markdown: paragraphs.join("\n\n") + "\n" };
}
