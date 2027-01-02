import { strFromU8 } from "fflate";
import { unzip } from "./unzip.ts";
import { DOMParser, parseHTML } from "linkedom";
import { posix } from "node:path";
import type { Asset } from "../items.ts";
import { assetName } from "./assets.ts";
import { authorList, cleanDate, cleanTitle, removeSoftHyphens, SOFT_HYPHEN } from "./check.ts";
import { BACK_START, FRONT_END, backPages, frontPages, pageKind, type PageFacts } from "./front-matter.ts";
import { BLOCK, headingPlaces, headingSlug, joinHeads, letteredLists, LINK_TO, lineLinks, lineMark, liveLinks, td } from "./markdown.ts";
import { gutenbergPages, plainName, titleLine } from "./gutenberg.ts";
import { drawnMath, picturedMath } from "./mathml.ts";
import { raisedText } from "./web.ts";

export interface EpubDoc {
  title?: string;
  author?: string;
  published?: string;
  body: string;
  /** The book's illustrations the text shows, to save as `assets/<name>` (D96). */
  assets: Asset[];
}

const IMAGE_EXT: Record<string, string> = { png: "png", jpg: "jpg", jpeg: "jpg", gif: "gif", webp: "webp", svg: "svg" };

const VOID = "area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr";

/** A chapter file parsed as HTML. */
function parse(xhtml: string): Document {
  // XHTML self-closing non-void tags (<a id="x"/>) would swallow content under an HTML parser.
  // A tab the typesetting tool escaped twice (`&amp;#9;`) at a line's start, around its list number, shows as
  // "&#9;" in every reader: it is a space (corpus run 2026-11-28). In the text ("write &amp;#9; for a tab") it stays.
  const html = xhtml
    // A download site's mark closing every page ("OceanofPDF.com", linked): not the book (corpus run 2026-11-29).
    .replace(/<p\b[^>]*>\s*<a\b[^>]*href="https?:\/\/(?:www\.)?oceanofpdf\.com\/?"[^>]*>(?:(?!<\/a>)[\s\S])*<\/a>\s*<\/p>/gi, "")
    // After a note's number ("1 .&amp;#9;From the introduction"): a space too.
    .replace(/([>.)\d][ \t\r\n]*)&amp;#x?9;/gi, "$1 ")
    .replace(/(>[ \t]*)&amp;#x?9;((?:[\da-z]{1,3}[.)]|[•·–-])?)(?:&amp;#x?9;)?/gi, "$1$2 ").replace(new RegExp(`<(?!(?:${VOID})\\b)([a-zA-Z][\\w:-]*)([^<>]*?)\\s*/>`, "g"), "<$1$2></$1>");
  const doc = parseHTML(html).document as unknown as Document;
  if (SOFT_HYPHEN.test(html)) removeSoftHyphens(doc);
  return doc;
}

const kind = (e: Element) => `${e.getAttribute("epub:type") ?? ""} ${e.getAttribute("role") ?? ""}`;
const NOTE = /\b(?:doc-)?(?:foot|end|rear)?note\b/;
const BACKLINK = /\b(?:doc-)?backlink\b/;
const BACK_TEXT = /^(?:go to note reference in text|back to (?:the )?(?:text|note reference)|return to (?:the )?text|↩\uFE0E?|⮌)$/i;

/** Marks a note's link back to its mark, removed with the note's number; and a page its notes were taken from. */
const BACK = "data-ore-back";
const EMPTIED = "data-ore-notes-taken";
/** A note mark's words: a number or one of the marks books use for a few notes. */
const MARK = /^\[?(?:\d{1,3}|[*†‡§])\]?$/;
/** Or a letter or two, or a note put in later ("16A"), in brackets (Project Gutenberg's [A]) or raised, never a bare word's letter ("Part I", "exercise 16A"):
 *  the note must also link back to this very mark (F985). */
const isMark = (a: Element, words = a.textContent?.trim() ?? "") => MARK.test(words) || /^\[(?:[A-Za-z]{1,2}|\d{1,3}[A-Z])\]$/.test(words) || (/^(?:[A-Za-z]{1,2}|\d{1,3}[A-Z])$/.test(words) && !!a.closest("sup"));

/** The note a numbered link points at, when the book marks neither as a note (Calibre's and Kindle's conversions):
 *  the note links back to the mark, whose id sits on the link, on the <sup> or <span> around it, or on an empty
 *  anchor just before it. The mark sits in running text, so a contents page or a heading's number isn't one, and an
 *  index's page numbers link one way. In 216 of Tyler's books it found 12,160 notes in 89; 70 of 70 checked were
 *  notes (stress test 2026-11-30). The note is the block that holds the link back, never a heading. */
function linkedNote(a: Element, target: Element, from: string, at: string, find: (href: string, from: string) => { target: Element } | undefined): Element | undefined {
  if (!isMark(a)) return undefined;
  const mark = a.parentElement && /^(?:SUP|SPAN|SMALL)$/.test(a.parentElement.tagName) && a.parentElement.textContent?.trim() === a.textContent?.trim() ? a.parentElement : a;
  // Words before the mark in its block: it is inside a sentence.
  const block = mark.closest("p, li, div, blockquote, td, dd");
  if (!block || mark.closest(HEADS)) return undefined;
  let before = "";
  const walk = (n: Node): boolean => {
    if (n === mark) return true;
    if (n.nodeType === 3) before += n.textContent;
    for (const c of Array.from(n.childNodes)) if (walk(c)) return true;
    return false;
  };
  walk(block);
  if ((before.match(/\S+/g) ?? []).length < 2) return undefined;
  const ids = new Set<string>();
  for (const e of [a, mark]) if (e.id) ids.add(e.id);
  // Empty anchors just before it (<a id="filepos…"></a><sup>…), or as the <sup>'s first child.
  for (const start of [mark.previousSibling, mark === a ? null : a.previousSibling]) {
    for (let x = start; x && !x.textContent?.trim(); x = x.previousSibling) if (x.nodeType === 1 && (x as Element).id) ids.add((x as Element).id);
  }
  if (!ids.size) return undefined;
  let note = target.textContent?.trim() && !/^(?:A|SPAN|SUP)$/.test(target.tagName) ? target : target.closest("p, li, div, aside, blockquote, dd");
  // A heading is a chapter's title, linked back from its contents page, never a note.
  if (!note || note.tagName === "BODY" || note.closest(HEADS) || note.querySelector(HEADS)) return undefined;
  const into = (file: string | undefined): boolean => {
    try {
      return (file ? posix.normalize(posix.join(posix.dirname(at), decodeURIComponent(file))) : at) === from;
    } catch {
      return false;
    }
  };
  const back = (b: Element) => {
    const [file, id] = (b.getAttribute("href") ?? "").split("#");
    if (!id || !into(file)) return false;
    try {
      return ids.has(decodeURIComponent(id));
    } catch {
      return false;
    }
  };
  let backs = Array.from(note.querySelectorAll("a[href]")).filter(back);
  if (!backs.length) return undefined;
  // A wrapper around more than the note (a Kindle <div id="filepos…"> around several paragraphs): the note is the
  // paragraph that holds the link back.
  // A note's own paragraphs (a list item with its text and its link back in two) stay whole.
  const own = backs[0]!.closest("p, li, aside, blockquote, dd");
  if (note.tagName === "DIV" && own && own !== note && note.contains(own) && note.querySelectorAll("p, li, blockquote, div").length > 1) {
    note = own;
    backs = backs.filter((b) => own.contains(b));
  }
  // One note per block: a block with the labels of several notes (links back into the text) is a run of notes.
  // Numbered labels only: a lettered link in a note is as often a pointer to another note ("as note [A]").
  const label = (b: Element) => b.textContent!.trim().replace(/[.)]$/, "");
  const links = (e: Element) => Array.from(e.querySelectorAll("a[href*='#']"));
  if (links(note).filter((b) => into(b.getAttribute("href")!.split("#")[0]) && MARK.test(label(b))).length > 1) return undefined;
  // A note of several paragraphs in a box of its own (Project Gutenberg's <div class="footnote">) is the whole box,
  // unless another paragraph in it is a note too: its mark links back to the text, not to another note ("see [B]").
  const BOX = 'div[class~="footnote"], aside[class~="footnote"]';
  const box = note.parentElement;
  // A numbered link to a chapter is none ("See chapter 1"): what a note's link goes back to links to the note.
  const cited = (id: string | undefined) => Array.from(box!.querySelectorAll("[id]")).some((e) => e.id === id && !note!.contains(e));
  const another = (b: Element) => {
    const to = !note!.contains(b) && isMark(b, label(b)) ? find(b.getAttribute("href")!, at)?.target : undefined;
    const holds = to?.closest(BOX) === null && (to.closest("p, li, td, dd, blockquote") ?? to.nextElementSibling);
    return !!holds && links(holds).some((l) => cited(l.getAttribute("href")!.split("#")[1]));
  };
  if (box?.matches(BOX) && box.firstElementChild === note && !links(box).some(another)) note = box;
  // A label set in a paragraph of its own, its words in the next: nothing to take.
  const words = (note.textContent ?? "").replace(backs.map((b) => b.textContent ?? "").join(""), "");
  if (!/[\p{L}\p{N}]/u.test(words.replace(/^[\s.):\][]+/, ""))) return undefined;
  for (const b of backs) b.setAttribute(BACK, "");
  return note;
}

/** A note no link leads back from, in a box named so whose label says its mark's number (Project Gutenberg's Language:
 *  `<div class="footnote"><a id="fn-58">Footnote 58:</a> …`). */
function labelledNote(a: Element, target: Element): Element | undefined {
  const box = target.closest('div[class~="footnote"], aside[class~="footnote"]');
  const n = target.textContent!.trim().match(/^(?:Footnote )?\[?(\d+)\]?[:.]?$/i)?.[1];
  if (!box || !n || target.tagName !== "A" || a.textContent!.trim().replace(/^\[|\]$/g, "") !== n) return undefined;
  target.setAttribute(BACK, "");
  return box;
}

/** Joins again the words a book's floated quote splits, set mid-word in the paragraph it stands beside (F2309:
 *  "“BusinBusiness 101 is surprisingess 101”"). The quote goes when the chapter says it anyway, else after the paragraph.
 *  One the book marks as a pull quote needs no other sign. */
function floatedQuotes(document: Document) {
  // In a script written with no spaces, a phrase in another one always stands against letters.
  const LETTER = /(?![\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}])\p{L}/u;
  const last = new Map<Element, Element>(); // the quote last set after each paragraph
  for (const e of Array.from(document.querySelectorAll("p > span, p > q"))) {
    const marked = /(?:^|\s)(?:doc-)?pull[-_]?quote(?:\s|$)/i.test(`${kind(e)} ${e.className}`);
    if (!marked && e.tagName === "Q") continue;
    const before = e.previousSibling, after = e.nextSibling;
    if (before?.nodeType !== 3 || after?.nodeType !== 3) continue;
    if (!LETTER.test(before.textContent!.replace(/\p{M}+$/u, "").slice(-1)) || !LETTER.test(after.textContent!.slice(0, 1))) continue;
    // A styled phrase that carries its own spaces ("it<i> the idea </i>in") is the sentence's.
    const text = e.textContent ?? "";
    if (!marked && (/^\s|\s$/.test(text) || text.split(/\s+/).length < 3)) continue;
    const p = e.parentElement!;
    e.remove();
    const body = document.body?.textContent;
    // A word or two is looked for whole ("Low." isn't said by "slowly"), and a picture is never the chapter's words.
    const said = text.trim().split(/\s+/).length < 3 ? spaced(body).includes(spaced(text)) : squash(body).includes(squash(text));
    if (said && !e.querySelector("img, svg")) continue;
    const own = document.createElement("p");
    own.append(...e.childNodes);
    (last.get(p) ?? p).after(own);
    last.set(p, own);
  }
}

/** A chapter as Markdown, its images pointed at saved copies; `image` saves one by its path in the book
 *  (undefined: not one to keep, null: the book names it but doesn't hold it).
 *  A link to a note (`note` finds it, in this file or the book's endnotes) becomes a Markdown footnote,
 *  numbered from `next`; `notes` are written under the chapter. `pictures`: the page holds only pictures,
 *  saved or missing (a cover, a plate), and no text. */
function chapterMarkdown(document: Document, image: (src: string) => string | null | undefined, note: (a: Element) => Element | undefined, next: () => number): { md: string; notes: string[]; pictures: boolean } {
  floatedQuotes(document);
  // An SVG wrapper around a cover or plate (<svg><image xlink:href>) becomes a plain image.
  for (const svg of Array.from(document.querySelectorAll("svg"))) {
    const href = svg.querySelector("image")?.getAttribute("xlink:href") ?? svg.querySelector("image")?.getAttribute("href");
    if (!href) continue;
    const img = document.createElement("img");
    img.setAttribute("src", href);
    svg.replaceWith(img);
  }
  // A picture the book names but doesn't hold is a marked gap with its alt text, so the text that points at it
  // isn't left pointing at nothing (D351).
  const gaps: string[] = [];
  for (const img of Array.from(document.querySelectorAll("img"))) {
    const saved = image(img.getAttribute("src") ?? "");
    if (saved) img.setAttribute("src", saved);
    else if (saved === null) {
      const alt = (img.getAttribute("alt") ?? "").replace(/\s+/g, " ").trim();
      const p = document.createElement("p");
      p.textContent = `OREGAP${gaps.push(alt ? `[missing figure: ${alt}]` : "[missing figure]") - 1}OREGAP`;
      img.replaceWith(p);
    } else img.remove();
  }
  // A link back from a note to the words it explains is the book's way around, not text: Penguin Random House's
  // "GO TO NOTE REFERENCE IN TEXT" under each of a book's 391 notes (corpus run 2026-11-28).
  for (const a of Array.from(document.querySelectorAll("a[href*='#']"))) {
    if (!BACK_TEXT.test(a.textContent?.trim() ?? "") && !BACKLINK.test(kind(a))) continue;
    const block = a.parentElement;
    a.remove();
    if (block && block !== document.body && !block.textContent?.trim() && !block.querySelector("img")) block.remove();
  }
  // A heading inside a figure is its caption (O'Reilly sets "Figure 1-5. …" as an <h6>: 56 in one book filled its
  // outline, corpus run 2026-11-28): it stays under the picture as a line of text.
  for (const h of Array.from(document.querySelectorAll("figure h1, figure h2, figure h3, figure h4, figure h5, figure h6, div.figure h1, div.figure h2, div.figure h3, div.figure h4, div.figure h5, div.figure h6"))) {
    const p = document.createElement("p");
    p.append(...Array.from(h.childNodes));
    h.replaceWith(p);
  }
  // A summary the book prints in its margin (Project Gutenberg's `sidenote`) opens the paragraph it stands beside, in bold:
  // on a line of its own it read as a broken sentence of the text, on nearly every page of Dewey's How We Think.
  for (const note of Array.from(document.querySelectorAll("div.sidenote")).reverse()) {
    const own = document.createElement("strong");
    own.append(...Array.from(note.childNodes));
    let p = note.nextElementSibling;
    if (p?.tagName !== "P") note.after((p = document.createElement("p")));
    p.prepend(own, " ");
    note.remove();
  }
  // A drawing typed in a table's cells ("|" beside "-------", a voice that steps down) keeps its places, as typed text:
  // as a table its strokes stood between rules of their own.
  for (const table of Array.from(document.querySelectorAll("table"))) {
    const rows = Array.from(table.querySelectorAll("tr")).map((tr) => Array.from(tr.children).map((c) => (c.textContent ?? "").replace(/\s+/g, " ").trim()));
    if (!rows.flat().includes("|") || !rows.flat().some((c) => /^-{5,}$/.test(c))) continue;
    const width = (i: number) => Math.max(...rows.map((r) => r[i]?.length ?? 0));
    const pre = document.createElement("pre");
    pre.append(Object.assign(document.createElement("code"), { textContent: rows.map((r) => r.map((c, i) => c.padEnd(width(i))).join(" ").trimEnd()).join("\n") }));
    table.replaceWith(pre);
  }
  // A line break inside a heading is how the book set it, not a second line: Markdown would end the heading there
  // ("# THE" over "ELEMENTS OF STYLE", a heading of one word in the outline).
  for (const br of Array.from(document.querySelectorAll("h1 br, h2 br, h3 br, h4 br, h5 br, h6 br"))) br.replaceWith(document.createTextNode(" "));
  // A heading is bold already: its <b> would show as "## **CHAPTER ONE**", in the outline and every citation
  // (F2303, Good Strategy/Bad Strategy's every chapter).
  for (const b of Array.from(document.querySelectorAll(":is(h1, h2, h3, h4, h5, h6) :is(strong, b)"))) b.replaceWith(...Array.from(b.childNodes));
  const notes: string[] = [];
  for (const a of Array.from(document.querySelectorAll("a[href]"))) {
    const target = note(a);
    if (!target || !target.isConnected) continue;
    const n = next();
    // A note linked both ways loses its number with its link back; any number left is the note's own ("400 workers").
    const linked = !!target.querySelector(`[${BACK}]`);
    for (const back of Array.from(target.querySelectorAll("a"))) if (BACKLINK.test(kind(back)) || back.hasAttribute(BACK)) back.remove();
    const said = td.turndown(target as unknown as HTMLElement).trim();
    const text = (linked ? said.replace(/^(?:\\?[.):]|\\\[\s*\\\])\s*/, "") : said.replace(/^\\?\[?\d+\\?\]?\\?[.)]?\s+/, "")).replace(/\s*\n\s*/g, " ");
    // A notes chapter whose notes all went under their own chapters is left with only its labels.
    const body = target.ownerDocument.body;
    body?.setAttribute(EMPTIED, String(Number(body.getAttribute(EMPTIED) ?? 0) + 1));
    target.remove();
    // The mark is the link, or the <sup> around it.
    const sup = a.parentElement && /^(?:SUP|SPAN|SMALL)$/.test(a.parentElement.tagName) && a.parentElement.textContent?.trim() === a.textContent?.trim() ? a.parentElement : a;
    sup.replaceWith(document.createTextNode(`ORENOTE${n}ORENOTE`));
    notes.push(`[^${n}]: ${text}`);
  }
  // A notes section left with only its heading is not text to read.
  for (const box of Array.from(document.querySelectorAll("section, aside, div, ol"))) if ((/\b(?:doc-)?(?:foot|end|rear)notes\b/.test(kind(box)) || box.matches("div.footnotes")) && !box.querySelector("li, p, aside, img") && !Array.from(box.querySelectorAll(HEADS)).reduce((t, h) => t.replace(h.textContent!, ""), box.textContent ?? "").trim()) box.remove();
  // A page its notes were taken from, left with headings and labels ("Chapter 3") and no sentence, is not text to read.
  // Mostly notes, then: two taken for each line left, so a short page (a poem) that gave up one note stays.
  const taken = Number(document.body?.getAttribute(EMPTIED) ?? 0);
  const BLOCKS = "p, li, td, blockquote, div, dd, dt, section, aside";
  const left = taken ? Array.from(document.body!.querySelectorAll(BLOCKS)).filter((e) => !e.querySelector(BLOCKS) && !e.closest(HEADS) && e.textContent?.trim()) : [];
  if (taken && !notes.length && taken >= 2 * left.length && !left.some((e) => (e.textContent?.match(/\S+/g) ?? []).length > 4)) return { md: "", notes, pictures: true };
  // A heading's stay: links in the book already lead to its plain words. One with an id may be a note's own number.
  raisedText(document, Array.from(document.querySelectorAll("sup, sub")).filter((e) => !e.id && !e.closest(HEADS)));
  const raw = td.turndown(document.body as unknown as HTMLElement).trim();
  const pictures = !notes.length && !raw.replace(/!\[[^\]]*\]\([^)]*\)|OREGAP\d+OREGAP/g, "").trim();
  // A mark the book sets in brackets ("[12]", Designing for Behavior Change) is a raised number like any other.
  const md = raw.replace(/ ?\\\[ORENOTE(\d+)ORENOTE\\\]/g, "ORENOTE$1ORENOTE").replace(/ORENOTE(\d+)ORENOTE/g, "[^$1]").replace(/OREGAP(\d+)OREGAP/g, (_, i) => gaps[Number(i)]!);
  return { md, notes, pictures };
}

/** Each class rule's font size in the book's CSS (`h1.name` or `.name` → em), and whether it is set not bold. */
function classSizes(sheets: string[]): Map<string, { size: number; plain: boolean; apart: boolean }> {
  const sizes = new Map<string, { size: number; plain: boolean; apart: boolean }>();
  for (const css of sheets) {
    for (const [, sel, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const size = /(?:^|;)\s*font-size\s*:\s*([\d.]+)(em|rem|%)/i.exec(body!);
      if (!size) continue;
      const plain = /(?:^|;)\s*font-weight\s*:\s*(?:normal|400|lighter)\b/i.test(body!);
      // Centred or set right: set apart from the text, as a heading is.
      const apart = /(?:^|;)\s*text-align\s*:\s*(?:center|right)\b/i.test(body!);
      for (const one of sel!.split(",")) {
        const m = /^\s*([a-z][a-z0-9]*)?\.([\w-]+)\s*$/i.exec(one);
        if (m) sizes.set(`${m[1]?.toLowerCase() ?? ""}.${m[2]}`, { size: Number(size[1]) / (size[2] === "%" ? 100 : 1), plain, apart });
      }
    }
  }
  return sizes;
}

const HEADS = "h1, h2, h3, h4, h5, h6";
/** The same words, each still whole. */
const spaced = (s: string | null | undefined) => ` ${(s ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;
const squash = (s: string | null | undefined) => (s ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** A chapter's number set as a heading of its own over its title ("1" or "CHAPTER 1", in its own box or not;
 *  then "The Long Game", and maybe a subtitle heading) is one heading: worded as the book's contents words it
 *  where the contents says the same words ("Chapter 1: The Long Game: From Fast Death to Slow Death"), else
 *  "1. The Long Game". About 40 of Tyler's 323 books came in split (corpus run 2026-11-29). */
// A Roman number is a well-formed one up to 399 (no book has more parts): any run of its letters read "Mix",
// "Vivid" and "Did" as numbers, and joined each to the subtitle heading under it (F960).
// In words only after "Chapter" ("CHAPTER TWENTY-ONE"): alone, "One" is as likely a title.
const NUMBERED = /^(?:(?:(?:chapter|part|book)\s+)?(?:\d+|(?=[ivxlc])c{0,3}(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3}))|(?:chapter|part|book)\s+(?:(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[-\s]?)?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen)?)\.?$/i;
function joinNumbered(docs: Map<string, Document>, toc: { file: string; label: string }[]): void {
  for (const [file, page] of docs) {
    const body = page.body;
    if (!body) continue;
    const labels = toc.filter((e) => e.file === file).map((e) => e.label.replace(/\s+/g, " ").trim());
    const order = Array.from(body.querySelectorAll(`p, li, blockquote, td, ${HEADS}`));
    // The next heading in the page, with no line of text between.
    const after = (h: Element): Element | undefined => {
      for (const x of order.slice(order.indexOf(h) + 1)) {
        if (h.contains(x)) continue;
        // A chapter's name may stand in capitals as a plain paragraph ("SUBJECT AND PREPARATION" under "CHAPTER XVIII").
        if (/^h[1-6]$/i.test(x.tagName) || (/^p$/i.test(x.tagName) && /^chapter/i.test(h.textContent!.trim()) && /^(?=.*\p{Lu}{3})[^\p{Ll}]{4,80}(?<![.:;,!?—])$/u.test(x.textContent!.trim()) && !x.querySelector("a[href], img, svg, math, table"))) return x;
        if (x.textContent?.trim()) return undefined;
      }
    };
    for (const h of Array.from(body.querySelectorAll(HEADS))) {
      const x = (h.textContent ?? "").replace(/\s+/g, " ").trim().replace(/\.$/, "");
      const title = NUMBERED.test(x) ? after(h) : undefined;
      if (!title || NUMBERED.test(title.textContent?.trim() ?? "") || !squash(title.textContent)) continue;
      const sub = after(title);
      const n = squash(x).replace(/^(?:chapter|part|book)/, "");
      let words: string | undefined;
      let used = [title];
      for (const take of sub ? [[title, sub], [title]] : [[title]]) {
        const tail = take.map((e) => squash(e.textContent)).join("");
        words = labels.find((l) => ["", "chapter", "part", "book"].some((w) => squash(l) === w + n + tail));
        if (words) {
          used = take;
          break;
        }
      }
      const level = Math.min(...[h, title].map((e) => Number(e.tagName[1]) || 6));
      const one = page.createElement(`h${level}`);
      const text = words ?? `${x}. ${(title.textContent ?? "").replace(/\s+/g, " ").trim()}`;
      // The number as a text of its own, so "1. Title" isn't escaped as if it started a list ("1\. Title").
      one.append(...(text.match(/^(\d+)(\..*)$/s)?.slice(1) ?? [text]));
      // The places links land on, in either heading.
      for (const e of [h, ...used]) for (const at of [e, ...Array.from(e.querySelectorAll("[id]"))]) if (at.id) one.append(Object.assign(page.createElement("a"), { id: at.id }));
      h.replaceWith(one);
      for (const e of used) e.remove();
    }
  }
}

/** A link to another place in the book (its "Begin Reading", a contents page, "see Chapter 4") came in as
 *  plain words, since doc.md has no anchors (F1028). It lands on a heading instead: the one its target
 *  is, holds or sits just before, else the last one above it. The link is written `[words](#heading)`,
 *  which the Reader follows; a heading whose words an earlier one already has is `#heading-1`, `-2`, ….
 *  One to a place in the text under a heading (a page, a figure, an index's entry) goes to the line there, marked at its
 *  end until the book's text is whole (`lineLinks`); the answer has the heading for each mark, should its line go.
 *  A link in a heading (a chapter title that leads back to the contents), around a picture, or to a
 *  place under no heading keeps its words only, as before. Notes are taken before this is read. */
function linkPlaces(docs: Map<string, Document>): string[] {
  const seen = new Map<string, number>();
  const pages = new Map([...docs.values()].map((page) => [page, headingPlaces(page, seen)]));
  // The heading right after each anchor, in its file or the next, with no text or picture between.
  const next = new Map<Element, { page: Document; at: Element }>();
  let after: { page: Document; at: Element } | undefined;
  const back = (page: Document, n: Node) => {
    const e = n.nodeType === 1 ? (n as Element) : undefined;
    if (e?.matches(HEADS)) after = { page, at: e };
    else if (e?.matches("img, svg") || (n.nodeType === 3 && n.textContent!.trim())) after = undefined;
    else for (const child of Array.from(n.childNodes).reverse()) back(page, child);
    if (e?.id && after) next.set(e, after);
  };
  for (const page of [...docs.values()].reverse()) if (page.body) back(page, page.body);
  const lines = new Map<Element, number>();
  const heads: string[] = [];
  for (const [from, page] of docs) {
    for (const a of Array.from(page.querySelectorAll("a[href]"))) {
      const href = a.getAttribute("href")!;
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || a.closest(HEADS) || a.querySelector("img") || !a.textContent?.trim()) continue;
      const [file, id] = href.split("#");
      let to: Document | undefined;
      let target: Element | null | undefined;
      try {
        to = file ? docs.get(posix.normalize(posix.join(posix.dirname(from), decodeURIComponent(file)))) : page;
        target = id ? to?.getElementById(decodeURIComponent(id)) : to?.body;
      } catch {
        continue;
      }
      // Project Gutenberg sets a chapter's anchor, empty, at the end of the line before its heading, or of the file before it.
      const named = target ? next.get(target) : undefined;
      const words = headingSlug(a.textContent);
      if (named && words && `${headingSlug(named.at.textContent ?? "")}-`.startsWith(`${words}-`)) [to, target] = [named.page, named.at];
      const place = target && pages.get(to!)!(target);
      if (!place || place.head.contains(a)) continue;
      if (!place.line || place.line.contains(a)) {
        a.setAttribute(LINK_TO, place.slug);
        continue;
      }
      if (!lines.has(place.line)) lines.set(place.line, heads.push(place.slug) - 1);
      a.setAttribute(LINK_TO, lineMark(lines.get(place.line)!));
    }
  }
  for (const [line, n] of lines) line.append(lineMark(n));
  return heads;
}

/** Lines a book ends one by one with `<br>` (Project Gutenberg's): a table typed with bars, dots and spaces is set in
 *  letters of one width, or its columns ran together; a line set in from the edge (an outline's levels, a verse) keeps its
 *  indent, as spaces the page shows. */
function typedLines(page: Document) {
  for (const p of Array.from(page.querySelectorAll("p"))) {
    if (p.querySelectorAll("br").length < 2 || p.querySelector("img, svg, math")) continue;
    // Where the file's own line ends is no column, nor is an ellipsis; one with a note's mark or a link keeps those instead.
    const words = p.cloneNode(true) as Element;
    for (const br of Array.from(words.querySelectorAll("br"))) br.replaceWith("\u0001");
    const lines = words.textContent!.replace(/(\S) *\n\s*(?=\S)/g, (all, end: string) => (end === "\u0001" ? all : `${end} `)).split("\u0001").map((l) => l.replace(/^\s*\n|\s+$/g, "")).filter(Boolean);
    const typed = lines.filter((l) => /\|| {3,}\S|(?:\. ){4}/.test(l.trim())).length;
    if (typed > 1 && typed * 3 > lines.length && !p.querySelector("a[href]")) {
      const pre = page.createElement("pre");
      pre.id = p.id;
      pre.textContent = lines.join("\n");
      p.replaceWith(pre);
      continue;
    }
    for (const span of p.querySelectorAll('span[style*="margin-left"]')) {
      const em = Number(span.getAttribute("style")!.match(/margin-left:\s*([\d.]+)em/)?.[1]);
      if (em > 0 && em < 20) span.prepend("\u2003".repeat(Math.ceil(em)));
    }
  }
}

/** A book that sets its chapter titles as styled paragraphs (`<p class="ct">Book 10</p>`), not headings,
 *  came in with no outline at all: 29 of 184 books in Tyler's library (corpus run 2026-11-28). The book's own
 *  table of contents names each title and where it is, so the line there that says that title becomes a
 *  heading, as deep as the entry sits in the contents. Only a line that says the entry's words (or most of
 *  them: "1" and "Turning" under "1 Turning") is changed, and only where no heading already says it. */
function outlineFromToc(docs: Map<string, Document>, toc: { file: string; id?: string; label: string; depth: number }[]): void {
  for (const e of toc) {
    const page = docs.get(e.file);
    const body = page?.body;
    if (!page || !body) continue;
    const want = squash(e.label);
    if (want.length < 1 || want.length > 200) continue;
    // A chapter's number and its title as two headings ("1", then "The Roots of Artificial Intelligence") that
    // the contents names as one ("1. The Roots of Artificial Intelligence") are one heading, as the contents says. The
    // title may be a plain line in the heading's own group (Standard Ebooks).
    for (const h of Array.from(body.querySelectorAll(HEADS))) {
      const next = h.nextElementSibling;
      // The contents names the title without the mark of a note on it.
      const said = next?.cloneNode(true) as Element | undefined;
      for (const mark of Array.from(said?.querySelectorAll("a[href*='#']") ?? [])) if (isMark(mark)) mark.remove();
      const [a, b] = [squash(h.textContent), squash(said?.textContent)];
      if (!next || !(/^h[1-6]$/i.test(next.tagName) || next.parentElement!.matches("hgroup")) || !a || !b || a + b !== want) continue;
      const [x, y] = [h.textContent!.trim(), said!.textContent!.trim()];
      const label = e.label.trim();
      h.append(label.startsWith(x) && label.endsWith(y) && label.length > x.length + y.length ? label.slice(x.length, label.length - y.length) : " ", ...Array.from(next.childNodes));
      next.remove();
      break;
    }
    if (Array.from(body.querySelectorAll(HEADS)).some((h) => squash(h.textContent) === want || (squash(h.textContent).length > 2 && want.includes(squash(h.textContent))))) continue;
    // Where the entry points: its anchor, or the page's start; then the next few lines from there, each a
    // block with text and no block inside it.
    // An anchor the page doesn't hold (a Kindle conversion's "#filepos2048") is read as the page's start.
    const anchor = e.id ? page.getElementById(e.id) : null;
    const lines = Array.from(body.querySelectorAll(BLOCK)).filter((b) => !b.querySelector(BLOCK) && b.textContent?.trim());
    const from = anchor ? lines.findIndex((b) => b === anchor || b.contains(anchor) || !!(anchor.compareDocumentPosition(b) & 4)) : 0;
    if (from < 0) continue;
    const leaves = lines.slice(from, from + 4);
    const hit = leaves.find((b) => squash(b.textContent) === want) ?? leaves.find((b) => {
      const t = squash(b.textContent);
      return t.length >= 3 && want.includes(t) && t.length >= want.length * 0.5;
    });
    if (!hit || hit.closest("nav, table, li")) continue;
    const h = page.createElement(`h${Math.min(6, e.depth)}`);
    // Number and title on two lines ("Chapter 4<br>Focusing on a Part") read as the contents words them.
    if (hit.querySelector("br")) h.textContent = e.label.replace(/\s+/g, " ").trim();
    else h.append(...Array.from(hit.childNodes));
    // The quote or box it alone sits in goes with it: a heading is never a quote ("> # Chapter 4").
    let box: Element = hit;
    while (box.parentElement && box.parentElement !== body && /^(?:blockquote|div)$/i.test(box.parentElement.tagName) && squash(box.parentElement.textContent) === squash(hit.textContent)) box = box.parentElement;
    box.replaceWith(h);
  }
}

/** One chapter of a book: its page's file, and whether it goes on from the chapter before. */
interface Page { path: string; page: Document; label?: string; goesOn?: boolean }
interface Entry { file: string; id?: string; label: string; depth: number }

/** The contents' own entries for chapters, each once (a book often holds its contents in two files): its top ones, and
 *  those under a title or a part that say they are one. */
const chapterEntries = (toc: Entry[]) => toc.filter((e, i) => (e.depth === 1 || /^(?:(?:an? |the )?(?:preface|foreword|introduction|prologue|epilogue)|chapter|book|part|[ivxlc]+\.|\d+\.?(?=\s|$))(?!\w)/i.test(e.label)) && toc.findIndex((x) => x.file === e.file && x.id === e.id) === i);

/** Project Gutenberg cuts a book into files by size, in the middle of a chapter: "Recall this chapter" stood between two
 *  paragraphs of talk XI and asked for eleven talks. Its chapters are where its contents says one starts, a file that
 *  starts at none goes on from the one before, and headings over nothing ("PART ONE") go with the chapter under them,
 *  but for a title page's lines (`front`). */
function contentsPages(pages: Page[], entries: Entry[], front: (text: string) => boolean): Page[] {
  const out: Page[] = [];
  for (const { path, page } of pages) {
    const body = page.body;
    if (!body) continue;
    const starts = new Map<Element, string>();
    for (const e of entries.filter((x) => x.file === path)) {
      const at = (e.id && page.getElementById(e.id)) || Array.from(body.querySelectorAll(HEADS)).find((h) => squash(h.textContent) === squash(e.label));
      if (at && at !== body && body.contains(at)) starts.set(at.closest(HEADS) ?? at, e.label);
    }
    const order = Array.from(body.querySelectorAll("*"));
    // The page from `at` on moves to a page of its own, inside the boxes it stood in.
    const cut = (at: Element): Document => {
      const rest = parse("<html><body></body></html>");
      let inner: Element | undefined;
      for (let node = at, parent; node !== body; node = parent) {
        parent = node.parentElement!;
        const box = parent.cloneNode(false) as Element;
        const after: Node[] = [];
        for (let n: Node | null = inner ? node.nextSibling : node; n; n = n.nextSibling) after.push(n);
        box.append(...(inner ? [inner] : []), ...after);
        inner = box;
      }
      // Copied in: a moved node still says it belongs to the page it left.
      rest.body.replaceWith(rest.importNode(inner!, true));
      return rest;
    };
    // Last first, so each cut takes one chapter.
    const cuts: Page[] = [];
    for (const [at, label] of [...starts].sort((a, b) => order.indexOf(b[0]) - order.indexOf(a[0]))) cuts.unshift({ path, page: cut(at), label });
    if (body.textContent?.trim() || body.querySelector("img, svg")) out.push({ path, page, goesOn: out.length > 0 });
    out.push(...cuts);
  }
  const chapters: Page[] = [];
  let over: Page | undefined;
  for (const p of out) {
    const body = p.page.body!;
    const bare = !body.querySelector("img, svg") && squash(body.textContent) === Array.from(body.querySelectorAll(HEADS)).map((h) => squash(h.textContent)).join("");
    if (over && (bare || !front(over.page.body!.textContent ?? ""))) body.prepend(...Array.from(over.page.body!.childNodes, (n) => p.page.importNode(n, true)));
    else if (over) chapters.push(over);
    if (over) p.goesOn = over.goesOn;
    over = bare ? p : undefined;
    if (!bare) chapters.push(p);
  }
  if (over) chapters.push(over);
  return chapters;
}

export function epubToDoc(data: Uint8Array): EpubDoc {
  const files = unzip(data);
  const read = (p: string) => {
    const f = files[p];
    if (!f) throw new Error(`EPUB is missing ${p}`);
    return strFromU8(f);
  };
  const opfPath = read("META-INF/container.xml").match(/full-path="([^"]+)"/)?.[1];
  if (!opfPath) throw new Error("EPUB container.xml has no rootfile");
  const opf = new DOMParser().parseFromString(read(opfPath), "text/xml");
  removeSoftHyphens(opf as unknown as Document);
  // An element by its name without its prefix: a package may write `<opf:item>` or `<dc:Title>` (deep import pass).
  const all = Array.from(opf.querySelectorAll("*")) as Element[];
  const tags = (tag: string) => {
    const local = tag.replace(/^.*:/, "").toLowerCase();
    return all.filter((e) => e.nodeName.replace(/^.*:/, "").toLowerCase() === local);
  };
  const text = (tag: string) =>
    Array.from(tags(tag)).map((e) => e.textContent?.replace(/\s+/g, " ").trim()).filter(Boolean);
  const manifest = new Map(
    Array.from(tags("item")).map((e) => [e.getAttribute("id"), { href: e.getAttribute("href") ?? "", type: e.getAttribute("media-type") ?? "", nav: /\bnav\b/.test(e.getAttribute("properties") ?? "") }]),
  );
  const dir = posix.dirname(opfPath);
  const chapters: string[] = [];
  const assets = new Map<string, Asset>();
  // The book's own table of contents (EPUB 3 nav document) is not a chapter to read.
  const spine = Array.from(tags("itemref"))
    .map((ref) => {
      const id = ref.getAttribute("idref");
      const item = manifest.get(id);
      if (!id || !item?.href) throw new Error(`This EPUB has an unresolved chapter (${id || "unnamed"}). Download the book again or export a fresh EPUB, then add it again.`);
      return item;
    })
    // A fixed-layout book may list a page as its picture: that page is the picture.
    .filter((item) => (/html/.test(item.type) && !item.nav) || /^image\//.test(item.type))
    .map((item) => ({ path: posix.join(dir, decodeURIComponent(item.href.split("#")[0]!)), picture: /^image\//.test(item.type) }));
  const docs = new Map(spine.map(({ path, picture }) => [path, parse(picture ? `<html><body><img src="${encodeURIComponent(posix.basename(path))}"/></body></html>` : read(path))]));
  for (const page of docs.values()) {
    picturedMath(page);
    joinHeads(page);
    letteredLists(page);
    typedLines(page);
  }
  // Project Gutenberg's licence, before the book and after it, is not the book (F2295: The
  // Elements of Style came in with 3,000 words of it). Its EPUBs mark both parts `pg-boilerplate`.
  let gutenberg = false;
  for (const page of docs.values()) for (const e of Array.from(page.querySelectorAll(".pg-boilerplate"))) {
    gutenberg = true;
    e.remove();
  }
  if (gutenberg) gutenbergPages(docs, text("dc:creator"));
  // A heading the book's own styles set well under its text's size and not bold is a line set apart (a program's
  // lines in Tyler's AI book), not a heading: it read as a run of big titles and filled the outline. A small heading
  // near the text's size stays one (that book's section heads are 0.896em over 0.92em text).
  const sheets = Array.from(manifest.values()).filter((i) => i.type === "text/css").map((i) => files[posix.join(dir, decodeURIComponent(i.href))]).flatMap((f) => (f ? [strFromU8(f)] : []));
  const sizes = classSizes(sheets);
  if (sizes.size) {
    const heavy = new Set<string>();
    for (const css of sheets) for (const [, sel, rule] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/(?:^|;)\s*font-weight\s*:\s*(?:bold|bolder|[6-9]00)\b/i.test(rule!)) continue;
      for (const one of sel!.split(",")) {
        const m = /^\s*([a-z][a-z0-9]*)?\.([\w-]+)\s*$/i.exec(one);
        if (m) heavy.add(`${m[1]?.toLowerCase() ?? ""}.${m[2]}`);
      }
    }
    // Every word of it inside <strong>, <b> or a bold class.
    const heavyEl = (e: Element) => /^(?:strong|b)$/i.test(e.tagName) || Array.from(e.classList).some((c) => heavy.has(`${e.tagName.toLowerCase()}.${c}`) || heavy.has(`.${c}`));
    const bold = (e: Element): boolean => {
      const kids = Array.from(e.childNodes).filter((n) => n.textContent?.trim());
      return kids.length > 0 && kids.every((n) => n.nodeType === 1 && (heavyEl(n as Element) || bold(n as Element)));
    };
    const styleOf = (e: Element) => Array.from(e.classList).map((c) => sizes.get(`${e.tagName.toLowerCase()}.${c}`) ?? sizes.get(`.${c}`)).find(Boolean);
    // The text's size: the size of the paragraph style the book uses most.
    const used = new Map<number, number>();
    for (const page of docs.values()) for (const para of Array.from(page.querySelectorAll("p"))) {
      const size = styleOf(para)?.size ?? 1;
      used.set(size, (used.get(size) ?? 0) + 1);
    }
    const text = [...used].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1;
    for (const page of docs.values()) {
      // In document order (linkedom's compareDocumentPosition misses a line in a <header> before one outside it).
      const lines = Array.from(page.querySelectorAll("p, h1, h2, h3, h4, h5, h6"));
      const texts = new Set(lines.filter((x) => x.textContent?.trim()));
      for (const h of Array.from(page.querySelectorAll(HEADS))) {
        const style = styleOf(h);
        // Or a little under the text's size, plain and set in line with it: a label over a quoted story ("Original
        // story:", 0.85em over 0.92em text, justified), where the book's real small heads are centred (0.896em).
        if (!style?.plain || (style.size >= text * 0.85 && (style.size >= text || style.apart))) continue;
        // Set in bold inside, though its own style is plain: a section head (Co-Active Coaching's
        // <h3 class="plain"><strong>, Grit's notes heads in a bold class; corpus run 2026-11-29).
        if (bold(h)) {
          // A heading is bold already: its <strong> would show as "### **Four Cornerstones**".
          for (const b of Array.from(h.querySelectorAll("strong, b"))) b.replaceWith(...Array.from(b.childNodes));
          continue;
        }
        // A page's opening heading names the page, however small the book sets it (its endnotes' heads); one under
        // the chapter's own title is not its opening ("USS Enterprise. Stardate: 42402.7" over a quoted scene).
        if (!lines.slice(0, lines.indexOf(h)).some((x) => texts.has(x))) continue;
        const p = page.createElement("p");
        p.append(...Array.from(h.childNodes));
        h.replaceWith(p);
      }
    }
  }
  // The cover picture as the book names it: EPUB 3's cover-image, EPUB 2's <meta name="cover">, or a picture
  // the book calls cover (cover.jpg, id="cover", coverImage), as many older books do: cover as a word of its
  // name, not inside one (discovery.png, recovery-curve.png). Known by path, held in the book or not.
  const coverId = Array.from(tags("meta")).find((m) => m.getAttribute("name") === "cover")?.getAttribute("content");
  const coverWord = (name: string) => /(?:^|[^a-z])cover(?![a-z])/i.test(name.replace(/([a-z])([A-Z])/g, "$1 $2"));
  const covers = new Set(
    Array.from(tags("item"))
      .filter((e) => /\bcover-image\b/.test(e.getAttribute("properties") ?? "") || (coverId && e.getAttribute("id") === coverId) || (/^image\//.test(e.getAttribute("media-type") ?? "") && coverWord(`${e.getAttribute("id")} ${posix.basename(e.getAttribute("href") ?? "")}`)))
      .map((e) => posix.normalize(posix.join(dir, decodeURIComponent(e.getAttribute("href") ?? "")))),
  );
  // What the book says each page is: its guide and landmarks (kinds), and its table of contents (names).
  const kinds = new Map<string, string[]>();
  const labels = new Map<string, string[]>();
  const say = (map: Map<string, string[]>, from: string, href: string | null, what: string | null | undefined) => {
    const word = what?.replace(/\s+/g, " ").trim();
    if (!href || !word || /^[a-z]+:/i.test(href)) return;
    let file: string;
    try {
      file = posix.normalize(posix.join(posix.dirname(from), decodeURIComponent(href.split("#")[0]!)));
    } catch {
      return;
    }
    map.set(file, [...(map.get(file) ?? []), word]);
  };
  // The table of contents in order, each entry with the page and the place on it it points at.
  const toc: { file: string; id?: string; label: string; depth: number }[] = [];
  const entry = (from: string, href: string | null, what: string | null | undefined, depth: number) => {
    const label = what?.replace(/\s+/g, " ").trim();
    if (!href || !label || /^[a-z]+:/i.test(href)) return;
    try {
      const [path, id] = href.split("#");
      toc.push({ file: path ? posix.normalize(posix.join(posix.dirname(from), decodeURIComponent(path))) : from, id: id ? decodeURIComponent(id) : undefined, label, depth: Math.max(1, depth) });
    } catch {}
  };
  for (const r of Array.from(tags("reference"))) say(kinds, opfPath, r.getAttribute("href"), r.getAttribute("type"));
  for (const e of Array.from(tags("item"))) {
    const file = posix.join(dir, decodeURIComponent(e.getAttribute("href") ?? ""));
    if (!files[file]) continue;
    if (/\bnav\b/.test(e.getAttribute("properties") ?? "")) {
      for (const nav of Array.from(parse(read(file)).querySelectorAll("nav"))) {
        const type = nav.getAttribute("epub:type") ?? "";
        for (const a of Array.from(nav.querySelectorAll("a[href]"))) {
          if (/\blandmarks\b/.test(type)) for (const t of (a.getAttribute("epub:type") ?? "").split(/\s+/)) say(kinds, file, a.getAttribute("href"), t);
          else if (/\btoc\b/.test(type)) {
            say(labels, file, a.getAttribute("href"), a.textContent);
            let depth = 0;
            for (let up: Element | null = a; up && up !== nav; up = up.parentElement) if (up.tagName === "OL" || up.tagName === "UL") depth++;
            entry(file, a.getAttribute("href"), a.textContent, depth);
          }
        }
      }
    } else if (e.getAttribute("media-type") === "application/x-dtbncx+xml") {
      const ncx = new DOMParser().parseFromString(read(file), "text/xml");
      removeSoftHyphens(ncx as unknown as Document);
      for (const point of Array.from(ncx.getElementsByTagName("navPoint"))) {
        const src = point.getElementsByTagName("content")[0]?.getAttribute("src") ?? null;
        const label = point.getElementsByTagName("text")[0]?.textContent;
        say(labels, file, src, label);
        let depth = 0;
        for (let up: Element | null = point; up; up = up.parentElement) if (up.nodeName.replace(/^.*:/, "") === "navPoint") depth++;
        entry(file, src, label, depth);
      }
    }
  }
  // A book whose own table of contents is missing or a stub (calibre's one "Start" entry) still has its
  // contents page: the page that links to the most other chapters stands in for it.
  if (toc.length < 3) {
    let best: { from: string; links: Element[] } | undefined;
    for (const [from, page] of docs) {
      const links = Array.from(page.querySelectorAll("a[href]")).filter((a) => {
        const href = a.getAttribute("href") ?? "";
        if (/^[a-z]+:/i.test(href) || !href.split("#")[0]) return false;
        try {
          return docs.has(posix.normalize(posix.join(posix.dirname(from), decodeURIComponent(href.split("#")[0]!))));
        } catch {
          return false;
        }
      });
      if (links.length >= 5 && links.length > (best?.links.length ?? 0)) best = { from, links };
    }
    for (const a of best?.links ?? []) entry(best!.from, a.getAttribute("href"), a.textContent, 1);
  }
  if (gutenberg) toc.splice(0, toc.length, ...toc.filter((e) => !titleLine(e.label.replace(/\s+/g, " ").trim(), text("dc:creator"))));
  joinNumbered(docs, toc);
  outlineFromToc(docs, toc);
  const heads = linkPlaces(docs);
  const creators = text("dc:creator").map((c) => (gutenberg ? plainName(c) : c));
  // Gutenberg writes a title page's lines as one title: "Calculus Made Easy / Being a very-simplest introduction to…".
  const title = gutenberg ? text("dc:title")[0]?.split(" / ")[0] : text("dc:title")[0];
  const names = [title, title?.split(/[:\u2014(]/)[0], ...creators].filter((s): s is string => !!s);
  const facts: PageFacts[] = [];
  let pages: Page[] = spine.filter(({ path }) => docs.has(path)).map(({ path }) => ({ path, page: docs.get(path)! }));
  // A contents that names few of the chapters (Leonardo's notebooks: 1 of 22) leaves the files as they are.
  const entries = gutenberg ? chapterEntries(toc) : [];
  const byContents = entries.length > 0 && entries.length * 2 >= pages.length;
  if (byContents) pages = contentsPages(pages, entries, (words) => pageKind({ types: [], labels: [], text: words, links: 0, linkWords: 0 }, names) === "fold");
  // A chapter's notes, written under it once it is whole.
  const notes: string[][] = [];
  let noted = 0;
  // Picture pages before the first page of words: a title plate or two is not the book, but a run of them
  // (a comic, a picture book) is: past PLATES they come in as the book's first pages (deep import pass).
  const PLATES = 2;
  let leading: { md: string; used: Map<string, Asset> }[] = [];
  const keepLeading = () => {
    if (leading.length > PLATES) {
      for (const page of leading) for (const [k, v] of page.used) assets.set(k, v);
      facts.push({ types: [], labels: [], text: "", links: 0, linkWords: 0 });
      chapters.push(`<!-- chapter ${chapters.length + 1} -->\n\n${leading.map((p) => p.md).join("\n\n")}`);
      notes.push([]);
    }
    leading = [];
  };
  for (const { path, page, label, goesOn } of pages) {
    const image = (src: string) => {
      const file = posix.normalize(posix.join(posix.dirname(path), decodeURIComponent(src.split("#")[0]!)));
      const ext = IMAGE_EXT[posix.extname(file).slice(1).toLowerCase()];
      const data = files[file];
      if (!ext || /^[a-z]+:/i.test(src)) return undefined;
      seen.add(file);
      if (!data) return null;
      const name = assetName(data, ext);
      used.set(name, { name, data });
      return `assets/${name}`;
    };
    const used = new Map<string, Asset>();
    const seen = new Set<string>(); // the pictures this page names, held or missing
    /** The place a link in the file `from` goes to, and the file it is in. */
    const find = (href: string, from: string) => {
      const [file, id] = href.split("#");
      if (!id || /^[a-z]+:/i.test(href)) return undefined;
      try {
        const at = file ? posix.normalize(posix.join(posix.dirname(from), decodeURIComponent(file))) : from;
        const to = decodeURIComponent(id);
        const target = docs.get(at)?.getElementById(to) ?? pages.find((p) => p.path === at && p.page.getElementById(to))?.page.getElementById(to);
        return target ? { at, target } : undefined;
      } catch {
        return undefined;
      }
    };
    const note = (a: Element) => {
      const to = find(a.getAttribute("href")!, path);
      return to && (NOTE.test(kind(to.target)) ? to.target : (linkedNote(a, to.target, path, to.at, find) ?? labelledNote(a, to.target)));
    };
    // The page's own kind, from its body and the blocks that hold it: a heading marked "title" names the heading, not the page.
    const types = Array.from(page.querySelectorAll(":is(body, section, article, div, nav, aside)[epub\\:type], :is(body, section, article, div, nav, aside)[role]")).flatMap((e) => kind(e).replace(/\bdoc-/g, "").split(/\s+/).filter(Boolean));
    const anchors = Array.from(page.querySelectorAll("a[href]"));
    const fact: PageFacts = { types: [...types, ...(byContents ? [] : (kinds.get(path) ?? []))], labels: byContents ? (label ? [label] : []) : (labels.get(path) ?? []), text: page.body?.textContent ?? "", links: anchors.length, linkWords: anchors.reduce((n, a) => n + (a.textContent?.match(/\S+/g) ?? []).length, 0) };
    const { md, notes: own, pictures } = chapterMarkdown(page, image, note, () => ++noted);
    if (pictures) {
      // A page with only an image before the text begins (the cover, a title plate), or one the book marks
      // as its cover, is not part of the book to read. One after the text has begun is an illustration on a
      // page of its own: it stays where it is, under the chapter it follows, with no recall of its own
      // (F569). A picture missing from the book is such a page too, its gap in its place.
      const cover = /\bcover\b/.test(kind(page.body ?? page.documentElement)) || [...seen].some((f) => covers.has(f));
      if (!md || cover) continue;
      if (!chapters.length) {
        leading.push({ md, used });
        continue;
      }
      for (const [k, v] of used) assets.set(k, v);
      chapters[chapters.length - 1] += `\n\n${md}`;
      continue;
    }
    if (leading.length) keepLeading();
    for (const [k, v] of used) assets.set(k, v);
    if (goesOn && chapters.length) {
      chapters[chapters.length - 1] += `\n\n${md}`;
      notes.at(-1)!.push(...own);
      continue;
    }
    facts.push({ ...fact, heading: md.match(/^#{1,6}[ \t]+(.+)$/m)?.[1]?.replace(/[*_`\\]/g, "") });
    chapters.push(`<!-- chapter ${chapters.length + 1} -->\n\n${md}`);
    notes.push(own);
  }
  if (!chapters.length) {
    // A book of only pictures, however few, is its pictures.
    leading = leading.length ? [...leading, ...Array(PLATES).fill({ md: "", used: new Map() })] : leading;
    keepLeading();
    if (chapters.length) chapters[0] = chapters[0]!.replace(/\n\n+$/, "");
  }
  if (!chapters.length) throw new Error("This EPUB has no text Ore can read: it may be locked with DRM, or its pages may be drawn as pictures Ore can't see. If you bought it, export a DRM-free copy from the store's app or add the book's PDF instead.");
  notes.forEach((own, i) => own.length && (chapters[i] += `\n\n${own.join("\n\n")}`));
  // The publisher's pages before the text stay, in their place; the mark after them lets the reader fold them.
  const front = frontPages(facts, names);
  const back = backPages(facts, names, front);
  if (back < chapters.length) chapters[back] = `${BACK_START}\n\n${chapters[back]}`;
  if (front) chapters[front] = `${FRONT_END}\n\n${chapters[front]}`;
  // Gutenberg's date is the e-book's release (2011 for Strunk's 1918 book), not the book's: none is better. So is
  // that of an e-book made from a library's scan or typed text, as it names its sources (Standard Ebooks).
  const remade = gutenberg || text("dc:source").some((s) => /^https?:\/\/[^/]*\b(?:gutenberg|archive|hathitrust|wikisource|books\.google)\./.test(s));
  const published = remade ? undefined : cleanDate(text("dc:date")[0]);
  const { body, ids } = lineLinks(drawnMath(chapters.join("\n\n")) + "\n", (n) => heads[n]);
  return { title: cleanTitle(title, { numbers: true }), author: authorList(creators), published, body: liveLinks(body, ids), assets: [...assets.values()] };
}
