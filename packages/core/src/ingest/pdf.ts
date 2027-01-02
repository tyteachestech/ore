import katex from "katex";
import { parseHTML } from "linkedom";
import { getDocument, Util } from "pdfjs-dist/legacy/build/pdf.mjs";
import * as pdfWorker from "pdfjs-dist/legacy/build/pdf.worker.mjs";
import type { PDFPageProxy, TextItem } from "pdfjs-dist/types/src/display/api";
import type { Asset } from "../items.ts";
import { assetName } from "./assets.ts";
import { pdfData } from "./pdf-data.ts";
import { authorsUnder, bookOwner, FILE_NAMED, nber, opinion, opinionParts, owner, printedDate, reference, strayTitle, tidied, unmixed, unplotted } from "./pdf-facts.ts";
import { authorList, cleanDate, cleanTitle, lineBreakSpace, MONO_FONT } from "./check.ts";
import { recognizedPages } from "./ocr.ts";
import type { Box, Cell, Region } from "./paddle.ts";
import { pageFigures, png, unseenText } from "./pdf-figures.ts";

export interface PdfDoc {
  title?: string;
  author?: string;
  /** The day page 1 says it was published. */
  published?: string;
  body: string;
  /** The figures its pages show, saved as `assets/<name>` (D122). */
  assets?: Asset[];
  /** Tables or formulas pdf.js reads only as lines of text, which the page reader would read properly (D125). */
  structure?: Structure[];
}

export type Structure = "tables" | "formulas";

/** Figures kept per PDF, and the size of one past which it is left out. */
// pdf.js runs its worker in-process here; handing it the module up front means it never has to find
// pdf.worker.mjs on disk, which a compiled `ore` (the app's bundled CLI) doesn't have.
(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = pdfWorker;

/** The size a PDF's figures may reach together: what the old limit of 80 figures of 5 MB each allowed at most. A
 *  count cut whole books short (Pro Git kept 80 of its 189 figures, 9 MB in all) though the cost is the bytes his
 *  library and Ore Sync carry, so only a runaway file is cut. */
const MAX_FIGURES_BYTES = 400 * 1024 * 1024;
/** Stands where the words of a scanned page, or of one whose letters have no names, couldn't be read. */
export const PAGE_UNREAD = "*This page’s words couldn’t be read here. Open the original to see it.*";
/** Where a figure past MAX_FIGURES_BYTES was: marked, as a missing one is (D351), not left out unsaid (deep import pass, pdfs-06). */
const PAST_FIGURES = `[missing figure: Ore keeps a PDF's first ${MAX_FIGURES_BYTES / 1024 / 1024} MB of figures; this one is in the original]`;
/** The figures a PDF keeps, each once, in order, up to the first that would take them past the budget. */
function withinFigureBudget(figures: Asset[], budget: number): Asset[] {
  const kept = new Map<string, Asset>();
  let size = 0;
  for (const f of figures) {
    if (kept.has(f.name)) continue;
    if ((size += f.data.length) > budget) break;
    kept.set(f.name, f);
  }
  return [...kept.values()];
}

interface Item {
  str: string;
  /** How many letters the page draws here, with those no reader can name, which `str` leaves out. */
  letters: number;
  x: number;
  y: number;
  /** Where the item ends, left to right. */
  end: number;
  /** Glyph height in points; 0 for rotated text (a margin stamp, an axis label), which is never a heading or title. */
  size: number;
  eol: boolean;
  /** Set in a bold or an italic face, by the font's name. */
  bold?: boolean;
  italic?: boolean;
  /** The font's name. */
  font: string;
  /** Set in a math font (TeX's cmmi, Cambria Math): a formula's letters and symbols. */
  math?: boolean;
  /** Set in a typewriter face (Courier, TeX's cmtt): code. */
  mono?: boolean;
  /** Which heading the page reader found this text in (D346), counted from 1; 0 on a
   *  page it read and found this text no heading on. Unset on a page it has not read, where the
   *  text's size decides. */
  head?: number;
}

interface Line {
  text: string;
  y: number;
  /** Where the line starts: a list item's later lines start past its bullet. */
  x: number;
  /** Where it ends. */
  end: number;
  /** The tallest glyph height on the line, in points: a heading is set larger than body text. */
  size: number;
  /** The font every word on the line is set in, when the text is set in another. */
  font?: string;
  /** Every word on the line is set in a typewriter face: a line of code, as written (`raw`, its
   *  spaces kept), with the width of one of its letters for the indent. */
  code?: { raw: string; cw: number };
  /** The page reader's word on whether this line is a heading, and which (Item.head). */
  head?: number;
  /** A space wider than one between words stands in it, as between a running head and its page number. */
  spaced?: boolean;
  /** The first line of a slide's box beside the one before it. */
  beside?: boolean;
  /** It opens with a small raised number, as an author's address does. */
  marked?: boolean;
}

/** Control characters, and marks with no width, that a PDF's fonts and its metadata leave in the text. The joiners stay: Persian and emoji need them. */
const visible = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u2060\ufeff]/g, "");
/** Quotes typed as two marks each, as TeX and old typists do (``so''): one mark, which search and Markdown read. */
const quoted = (s: string, font: string) => (/``|''|‘‘|’’/.test(s) && !MONO_FONT.test(font) ? s.replace(/``|‘‘/g, "“").replace(/(?<=[\p{L}\d]{2}|[.,;:!?)])(?:''|’’)(?!\()/gu, "”") : s);
/** What TeX's symbol font, and its italic one, draw for characters 0 to 31, which a PDF may give only by number: a minus
 *  sign came in as a NUL. An italic NUL is any letter the PDF's own table can't name. */
const TEX_SYMBOLS = "−·×∗÷⋄±∓⊕⊖⊗⊘⊙○∘•≍≡⊆⊇≤≥≼≽∼≈⊂⊃≪≫≺≻";
const TEX_ITALIC = "\ufffdΔΘΛΞΠΣΥΦΨΩαβγδϵζηθικλμνξπρστυϕχ";

/** Cambria Math's glyphs that no character names, by their number in the font: where a PDF made from Word gives only that,
 *  it reads as the character of the same number, "(1 − α)" as "ሺ1 െ 𝛼ሻ" (arXiv 1907.00345), in scripts Cambria never had
 *  (Cambria Math itself has no Hebrew or Arabic either). A run of glyphs each. */
const CAMBRIA: [from: number, names: string][] = [
  [0x5ec, "∫"], [0x723, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"], [0x7d9, "αβγδεζηθικλμνξοπρσςτυφχψω"],
  [0xb34, "0123456789+−="], [0xbba, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"], [0xc08, "αβγδεζηθικλμνξοπρσςτυφχψω"],
  [0xd24, "\u0305\u0305"], [0xd45, "+−±×·"], [0xd4c, "=≠≈<>≤≥"], [0xd5b, "{{{{}}}}[[[[]]]](((())))"], [0xda5, "√√√√√"], [0xdb1, "∫"],
  [0xdcd, "∑"], [0xdd1, "∏"], [0xddc, "\u0302\u0302"], [0xde0, "\u0302\u0302\u0302"], [0xde8, "\u0303\u0303"], [0x1236, "\u0307"], [0x123a, "(){}[]()[]{}()[]{}()[]{}"],
];
/** The Symbol font's letters from U+F020 and signs from U+F0A1, which Word gives by its private numbers: "τ" is an empty box. */
const SYMBOL: [from: number, names: string][] = [
  [0xf020, " !∀#∃%&∋()∗+,−./0123456789:;<=>?≅ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ[∴]⊥_‾αβχδεφγηιϕκλμνοπθρστυϖωξψζ{|}∼"],
  [0xf0a1, "ϒ′≤⁄∞ƒ♣♦♥♠↔←↑→↓°±″≥×∝∂•÷≠≡≈…│─↵ℵℑℜ℘⊗⊕∅∩∪⊃⊇⊄⊂⊆∈∉∠∇®©™∏√⋅¬∧∨⇔⇐⇑⇒⇓◊⟨®©™∑"], [0xf0f1, "⟩∫"],
];
const named = (c: string, runs: [number, string][]) => runs.flatMap(([from, names]) => names[c.charCodeAt(0) - from] ?? [])[0];

/** A page as it is shown: its box, and where a place in the file is on it. Slides are often stored on their side. */
function upright(page: PDFPageProxy): { view: number[]; place: (at: number[]) => number[] } {
  if (!page.rotate) return { view: page.view, place: (at) => at };
  const { width, height, transform: [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] } = page.getViewport({ scale: 1 });
  return { view: [0, 0, width, height], place: (at) => Util.transform([a, -b, c, -d, e, height - f], at) };
}

function toItem(it: TextItem, font: (name: string) => string, place: (at: number[]) => number[]): Item {
  const [a = 0, b = 0, c = 0, d = 0, x = 0, y = 0] = place(it.transform);
  // Turned text (a margin stamp, an axis label) has no size; a scan's text layer, tilted a degree or two with
  // the page, is the text's own size, or the page's text reads as a margin to drop (deep import pass, pdfs-01).
  // Letters slanted on a level line ("σ", in a font with no italic) are not turned.
  const tilted = Math.abs(Math.atan2(b, a)) > 0.1 || (!!b && Math.abs(Math.atan2(-c, d)) > 0.1) || a <= 0 || d <= 0;
  const size = (b || c) && tilted ? 0 : Math.round(Math.hypot(c, d) * 10) / 10;
  // Arabic set in its shaped letters (how word processors write it) reads as plain Arabic letters,
  // which search, highlights and the tutor can match.
  const name = font(it.fontName);
  // A letter TeX's fonts leave unnamed is marked as one, so "TD(λ)" with its λ lost never reads as "TD()".
  const tex = name.replace(/^[A-Z]{6}\+/, "");
  const symbols = /^(?:cmsy|txsy)|cm_maths_symbols/i.test(tex) ? TEX_SYMBOLS : /^cmmi/i.test(tex) ? TEX_ITALIC : /^cm(?:r|bx|ti)\d/i.test(tex) ? "" : undefined;
  const word = /^cambria/i.test(tex) ? it.str.replace(/math/i.test(tex) ? /[\u0590-\u137f]/g : /[\u05ec\u0700-\u137f]/g, (c) => named(c, CAMBRIA) ?? "\ufffd") : /^symbol/i.test(tex) ? it.str.replace(/[\uf020-\uf0ff]/g, (c) => named(c, SYMBOL) ?? c) : it.str;
  const raw = symbols === undefined ? word : it.str.replace(/[\0-\x08\x0b-\x1f]/g, (c) => symbols[c.charCodeAt(0)] || "\ufffd");
  // Wingdings draws a list's squares, arrows and ticks on letters: "§" there is a bullet, not a section sign.
  const str = /wingdings/i.test(name) && /^[§Øünqvlþ\uF06C\uF06E\uF071\uF075-\uF077\uF095-\uF0A2]$/.test(raw) ? "•" : quoted(visible(raw), name).replace(/[\uFB50-\uFDFF\uFE70-\uFEFE]+/g, (s) => s.normalize("NFKC"));
  return { str, letters: it.str.trim().length, x, y, end: x + (it.width ?? 0) * (a < 0 ? -1 : 1), size, eol: it.hasEOL, font: name, ...(word !== it.str || /[\u{1d400}-\u{1d7ff}]/u.test(it.str) ? { math: true } : faceOf(name)) };
}

/** Math fonts set every variable in italic: that is notation, not emphasis. */
const MATH_FONT = /^(?:cmmi|cmsy|cmex|cmbsy|msam|msbm|eufm|rsfs|stmary|wasy)|math|symbol/i;
const BOLD_FONT = /bold|black|heavy|semibold|demi|[-_](?:bd|blk|medi)|^cm(?:ss)?bx|^sfbx|^r[pt]xb/i;
const ITALIC_FONT = /italic|oblique|ita(?:l)?$|[-_]it(?:[A-Z]|$)|^cmti|^cmsl|^cmssi|^sfti|^sfsl|^r[pt]xb?(?:i|sl)$/i;

/** Bold and italic from the font's name ("NimbusRomNo9L-Medi", "Helvetica-BoldOblique", TeX's
 *  "CMBX10" and "CMTI10"), its subset tag ("ABCDEF+") left off. */
export function faceOf(font: string): { bold?: boolean; italic?: boolean; math?: boolean; mono?: boolean } {
  // Prawn (Asciidoctor's PDFs) tags a subset in lower-case hex: "ab480e+mplus1mn-regular".
  const name = font.replace(/^[A-Za-z0-9]{6}\+/, "");
  if (!name) return {};
  if (MATH_FONT.test(name)) return { math: true };
  if (MONO_FONT.test(name)) return { mono: true };
  return { bold: BOLD_FONT.test(name) || undefined, italic: ITALIC_FONT.test(name) || /[a-z]It$/.test(name) || undefined };
}

// Marks kept in the text while lines are joined, written as Markdown once a paragraph is whole:
// bold, italic and typewriter runs, and a footnote's mark (its label between REF and END).
const B = "\uE000", B_ = "\uE001", I = "\uE002", I_ = "\uE003", C = "\uE004", C_ = "\uE005", REF = "\uE010", END = "\uE011";
/** The text with its marks left out, for every check on what a line says. */
const plain = (s: string) => s.replace(/\uE010[^\uE011]*\uE011/g, "").replace(/[\uE000-\uE005]/g, "");

/** A paragraph's runs as Markdown: one run across a line break or a hyphen stays one. */
function emphasis(s: string): string {
  return s
    // A * printed inside a word ("F*ck") is the word's own: bare, it ended the italics around it. Two "~" ("y~N(0, 1), x~N(0, 2)")
    // struck out what is between them. Code and formulas keep theirs, a web address its "/~name".
    .replace(new RegExp(`${C}[^${C_}]*${C_}|\\$(?!\\s)[^$]*(?<!\\s)\\$(?!\\d)|(?<=\\p{L})\\*+(?=\\p{L})|\\*+(?=[${B}-${I_}])|(?<=[${B}-${I_}])\\*+|(?<!/)(?:~(?=.*~)|(?<=~.*)~)`, "gu"), (m) => (/^[*~]/.test(m) ? m.replace(/./g, "\\$&") : m))
    .replace(new RegExp(`${C_}(\\s*)${C}`, "g"), "$1")
    .replace(/[\uE004\uE005]/g, "`")
    .replace(new RegExp(`${I_}${B_}(\\s*)${B}${I}`, "g"), "$1")
    .replace(new RegExp(`${B_}(\\s*)${B}`, "g"), "$1")
    .replace(new RegExp(`${I_}(\\s*)${I}`, "g"), "$1")
    // Markdown shows its stars where one stands between a sign and a letter ("**Coefficient (**β"): the sign goes outside.
    .replace(/(\s*[^\s\p{L}\p{N}\uE000-\uE011`$]+)([\uE001\uE003]+)(?=[\p{L}\p{N}])/gu, "$2$1")
    .replace(/(?<=[\p{L}\p{N}])([\uE000\uE002]+)([^\s\p{L}\p{N}\uE000-\uE011`$]+\s*)/gu, "$2$1")
    .replace(new RegExp(`${B}(\\s*)${B_}|${I}(\\s*)${I_}`, "g"), "$1$2")
    .replace(/[\uE000\uE001]/g, "**")
    .replace(/[\uE002\uE003]/g, "*");
}

/** A manuscript's line numbers, counting up from page to page (or on each) left of its lines, where at least half the
 *  file's lines have one: they stood inside every sentence ("providing68 a wide array"). A list's numbers stay: its
 *  lines are no sentences running on from one to the next. */
function dropLineNumbers(pages: Item[][]): void {
  let rows = 0, on = 0, prev = 0, prose = 0;
  /** The numbers of lines that go on with a sentence. */
  const runs = new Set<Item>();
  const numbers = pages.flatMap((page) => {
    const words = page.filter((i) => i.str.trim());
    rows += new Set(words.map((i) => Math.round(i.y))).size;
    const first = words.filter((i) => /^\s*\d{1,4}\s*$/.test(i.str) && words.every((o) => o === i || Math.abs(o.y - i.y) >= 2 || o.x > i.end));
    const at = (i: Item) => first.filter((o) => Math.abs(o.end - i.end) < 1).length;
    const most = Math.max(0, ...first.map(at));
    const own = first.filter((i) => at(i) === most).sort((a, b) => b.y - a.y);
    for (const i of own) if (/^\p{Ll}.{40}/u.test(words.filter((o) => o !== i && Math.abs(o.y - i.y) < 2).map((o) => o.str).join(" "))) runs.add(i);
    return own;
  });
  /** The numbers counted up without a gap, one run after another: a table's years on a later page are none of the lines'. */
  const counted: Item[][] = [];
  for (const i of numbers) {
    const n = Number(i.str);
    if (runs.has(i)) prose++;
    if (n === prev + 1 || n === 1) on++;
    if (n === prev + 1 && counted.length) counted.at(-1)!.push(i);
    else counted.push([i]);
    prev = n;
  }
  if (on < 20 || on <= numbers.length * 0.9 || numbers.length * 2 <= rows || prose * 4 <= numbers.length) return;
  let last = -Infinity;
  for (const run of counted) {
    const from = Number(run[0]!.str) - last;
    if (!(from > 0 && from <= 3) && !(run.length > 4 && run.filter((i) => runs.has(i)).length * 4 > run.length)) continue;
    last = Number(run.at(-1)!.str);
    for (const i of run) i.str = "";
  }
}

/** Text set smaller than the body entirely beside the body's column: a textbook's margin notes,
 *  taken out of the lines they sit beside. Two columns of body text are both the body, so only
 *  smaller text outside every column goes. A note that defines its term (a psychology or biology
 *  textbook's margin glossary, D319) is kept, in its order, for the page's end; one
 *  that only repeats a word of the text beside it (AIMA's margin terms) or is too short to say
 *  anything ("see p. 12") says nothing the text doesn't, and goes. */
function splitMargins(items: Item[], body: number): { items: Item[]; notes: string[] } {
  const lines = items.filter((i) => i.str.trim().length >= 20 && Math.abs(i.size - body) <= body * 0.1);
  if (!body || !lines.length) return { items, notes: [] };
  const left = Math.min(...lines.map((i) => i.x));
  const right = Math.max(...lines.map((i) => i.end));
  // The page's foot, below the column, is no note beside it.
  const foot = Math.min(...lines.map((i) => i.y)) - body * 2;
  // Nor is its head, small print that goes on over the column: a journal's name, then "5 of 31" at the right.
  const top = Math.max(...items.filter((i) => i.str.trim()).map((i) => i.y)) - 1;
  const head = items.some((i) => i.y > top && i.str.trim() && i.size < body * 0.9 && i.end > left && i.x < right) ? top : Infinity;
  // A small number right before the column is a reference's own.
  // Nor is a footnote's sign, or a small paragraph's short last line under lines that run over the column.
  const ends = (i: Item) => items.some((o) => o.size === i.size && Math.abs(o.x - i.x) < 2 && o.y > i.y + 1 && o.y - i.y < i.size * 1.5 && o.end > left && o.x < right);
  const beside = (i: Item) => !!i.str.trim() && !i.mono && !/^[*∗†‡§]$/.test(i.str.trim()) && i.size < body * 0.9 && i.y > foot && i.y < head && ((i.end <= left - 2 && !(left - i.end < body && /^\d{1,3}$/.test(i.str.trim()))) || i.x >= right + 2) && !ends(i);
  // Small print that starts in the margin and runs on over the column (PLOS's captions) is the column's, its "Fig 2" too.
  const own = new Set<Item>();
  const row = items.filter((i) => i.str.trim());
  for (let k = row.length - 1; k > 0; k--) {
    const [i, next] = [row[k - 1]!, row[k]!];
    if (beside(i) && i.end <= left && (own.has(next) || !beside(next)) && next.size === i.size && Math.abs(next.y - i.y) < 1 && next.x >= i.end - 1 && next.x - i.end < i.size) own.add(i);
  }
  const noted = (i: Item) => beside(i) && !own.has(i);
  // A note's lines follow each other a line apart on one side; a gap or the other side starts the next.
  const groups: Item[][] = [];
  let last: Item | undefined;
  for (const i of items.filter((i) => noted(i) && i.size)) {
    const same = last && i.x >= right === last.x >= right && Math.abs(i.y - last.y) <= last.size * 1.4;
    // A small table's rows set further apart than a note's lines, each starting where the one above does, are one
    // note: alone, a row of three words ("Year Bend Shift") read as too short to say anything (deep import pass, pdfs-03).
    // A row is cells side by side; terms stacked one to a line down the margin (AIMA's) stay notes of their own.
    const head = groups.at(-1)?.[0];
    const cells = head ? groups.at(-1)!.filter((c) => Math.abs(c.y - head.y) <= 1 && c.str.trim()).length : 0;
    const row = last && head && cells >= 2 && i.x >= right === last.x >= right && Math.abs(i.x - head.x) <= 2 && Math.abs(i.y - last.y) <= last.size * 2.5;
    if (same || row) groups.at(-1)!.push(i);
    else groups.push([i]);
    last = i;
  }
  const text = items.filter((i) => !noted(i)).map((i) => i.str).join(" ");
  const norm = (t: string) => plain(t).toLowerCase().replace(/[\s\u00ad]+/g, " ").replace(/[.,;:]$/, "").trim();
  const said = norm(text);
  const notes = groups.flatMap((g) => {
    let note = "";
    g.forEach((i, k) => {
      const prev = g[k - 1];
      if (prev && Math.abs(i.y - prev.y) > 1) note = /\p{L}-$/u.test(plain(note)) && /^\p{Ll}/u.test(i.str) ? note.replace(/-(?=[\uE000-\uE005]*$)/, "") : note.trimEnd() + " ";
      else if (prev && i.x > prev.end + 0.5 && !/\s$/.test(note)) note += " "; // the space between two runs is an item of its own, left out
      note += styled(i);
    });
    const words = plain(note).trim().split(/\s+/).length;
    return words < 4 || said.includes(norm(note)) ? [] : [note.trim()];
  });
  return { items: items.map((i) => (noted(i) ? { ...i, str: "" } : i)), notes };
}

const SUPER: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "−": "⁻", "-": "⁻", "+": "⁺" };
/** TeX's older fonts draw an accent on its own, before its letter ("Magn´e", "Rodr´ıguez"), a cedilla after it. Code
 *  keeps its own ("weight~age"). */
const ACCENTS: Record<string, string> = { "´": "\u0301", "`": "\u0300", "ˆ": "\u0302", "˜": "\u0303", "¨": "\u0308", "ˇ": "\u030c", "˘": "\u0306", "¯": "\u0304", "˚": "\u030a", "˝": "\u030b", "¸": "\u0327" };
const accented = (t: string) => t.replace(/\uE004[^\uE005]*\uE005|(?<=\p{L})´(?=(?:s|m|ll|re)(?!\p{L}))|(?:(?<=\p{L}[\uE000-\uE003]*)|(?<!\S)(?=.\p{Lu}\p{Ll}))([´`ˆ˜¨ˇ˘¯˚˝])([\uE000-\uE003]*)([A-Za-zı])|([cCsStT])(¸)/gu, (all, before?: string, marks = "", on?: string, under?: string, after?: string) => {
  const one = ((on ?? under ?? "").replace("ı", "i") + (ACCENTS[before ?? after ?? ""] ?? "")).normalize("NFC");
  return one.length === 1 ? marks + one : all;
});
const raise = (t: string) => [...t].map((c) => SUPER[c] ?? c).join("");

/** Small digits raised above the line: a power after a number or a lone letter ("10¹¹", "d²"),
 *  or a lowered letter or a formula's (`low`: "ηp²", "ax²"), else a footnote's mark after a word ("rational²"), kept apart as REF…END until its note is
 *  found. A footnote's own number, first on its line, stays. */
function raised(cur: Line, base: number, it: Item, after: boolean, low: boolean): { text: string; power: boolean } | null {
  const t = it.str.trim();
  const text = plain(cur.text);
  const marks = /^\d{1,3}(?:[,–-] ?\d{1,3})+$/.test(t);
  if (!t || !(marks || /^[−+-]?\d[\d.]*$|^[−+-]$/.test(t) || (after && /^[.\d]+$/.test(t))) || !text.trim() || !it.size || it.size >= cur.size * 0.85 || it.y <= base + 1) return null;
  // A mark sits right after a word or its punctuation; a raised number after a space (a fraction's
  // top, "¹⁄₂") is left as it is.
  if (/\s$/.test(text) && !after) return null;
  const power = !(marks && !low && /\p{L}{2}[^\p{L}\d]*$/u.test(text)) && (after || low || /[−+-]/.test(t) || /[\d/|‖∥]$/.test(text) || /(?:^|[^\p{L}])\p{L}$/u.test(text));
  return { text: power ? raise(t) : marks || /^\d{1,3}$/.test(t) ? REF + t + END : "", power };
}

/** An item's text with its bold or italic run marked, spaces kept outside the marks. */
function styled(it: Item): string {
  if (it.mono && it.str.trim()) return it.str.replace(/^(\s*)(.*?)(\s*)$/s, `$1${C}$2${C_}$3`);
  if (!(it.bold || it.italic) || !/[\p{L}\d]/u.test(it.str)) return it.str;
  const [, lead, core, tail] = it.str.match(/^(\s*)(.*?)(\s*)$/s)!;
  return lead + (it.bold ? B : "") + (it.italic ? I : "") + core + (it.italic ? I_ : "") + (it.bold ? B_ : "") + tail;
}

/** A list item's number or bullet alone, a symbol font's private letters included. */
const MARKER = /^(?:\(?\d{1,3}[.)]|[–\u2022\u2023\u25CF\p{So}\p{Co}])$/u;

/** `deck`: a slide, where what stands far to the right on another baseline or in another size is another box's. */
function pageLines(items: Item[], deck = false): Line[] {
  const lines: Line[] = [];
  let cur: Line | null = null;
  /** The last text added was a raised power, so a sign or digit right after it belongs to it. */
  let up = false;
  let last: Item | undefined;
  /** Where the line's last full-size text stands: a formula may start on a fraction's foot, over which a lowered 2 is not raised. */
  let base = 0;
  for (const [n, it] of items.entries()) {
    if (cur && last?.size && it.size && it.str.trim()) {
      const step = Math.abs(it.y - last.y);
      const box = deck && !it.math && !last.math && it.x > cur.end + it.size * 2 && (step > 0.5 || Math.abs(it.size - last.size) > 0.5 || it.mono !== last.mono);
      if (/^\p{Lu}$/u.test(plain(cur.text).trim()) && last.size > it.size * 1.8) {
        // A drop cap: the space the file leaves around it is not a word's, but "A" and "I" may be words.
        const text = /^[AIO]/.test(plain(cur.text)) ? cur.text : cur.text.trimEnd();
        Object.assign(cur, { text, x: it.x, y: it.y, size: 0 });
      }
      // Text a line's height away is another line, though the file names no line's end there: a running head drawn right
      // after the page's last words, a list's next item. So is the text after a larger bold word ("Abstract") on its
      // line. A formula's parts stand above and below their line.
      // So is a large number drawn before the line's start (a box's "2" beside its question).
      else if (box || (step >= Math.min(it.size, last.size) || (it.size > last.size * 1.8 && it.end < cur.x) ? (!it.math && !last.math) || (deck && step > it.size * 2) : last.bold && !it.bold && it.size <= last.size * 0.8 && it.str.length > 40)) {
        lines.push(cur);
        cur = null;
      }
    }
    const low = !!cur && !!last && /\p{L}/u.test(last.str) && (last.math || (last.size < cur.size * 0.85 && last.y <= cur.y));
    if (it.str.trim()) last = it;
    // A line starts where its first kept text is, so a dropped margin note never moves it.
    if (it.str.trim()) {
      cur ??= { text: "", y: it.y, x: it.x, end: it.end, size: 0, head: it.head, font: it.font, code: { raw: "", cw: it.mono ? (it.end - it.x) / it.str.length : 0 } };
      if (it.x > cur.end + it.size * 0.5) cur.spaced = true;
      if (it.font !== cur.font || it.x > cur.end + it.size * 2) cur.font = undefined;
      cur.end = Math.max(cur.end, it.end);
      if (!it.mono) cur.code = undefined;
      if (it.size >= cur.size * 0.85) base = it.y;
      const sup = raised(cur, base, it, up, low);
      up = !!sup?.power;
      if (sup !== null) {
        cur.text += sup.text;
        cur.code = undefined;
        continue;
      }
      // A list's number or bullet is often set a little larger than its words, and says nothing of the line's size.
      if (MARKER.test(plain(cur.text).trim())) cur.size = 0;
      if (it.size && cur.size && cur.size < it.size * 0.85 && cur.y > it.y + 1 && it.x - cur.end < it.size * 0.3 && /^\d{1,3}$/.test(plain(cur.text).trim())) cur.marked = true;
      if (!cur.size || /[\p{L}\p{N}]/u.test(it.str)) cur.size = Math.max(cur.size, it.size);
    }
    if (cur) cur.text += styled(it);
    if (cur?.code) cur.code.raw += it.str;
    // A power drawn over the letter's own index ends no line, though the file steps back for it.
    const next = items[n + 1];
    if (it.eol && cur && !(it.math && next?.math && next.y > it.y && next.y - it.y < cur.size)) {
      lines.push(cur);
      cur = null;
    }
  }
  if (cur) lines.push(cur);
  // A note's number in a font of raised figures ("system.1 Aside") has the text's own size and line.
  const mark = (t: string) => t.replace(/(?<!\b(?:Table|Figure|Section|Chapter)\.)(?<=\p{Ll}{4}[.,][”’"]?)\d{1,3}(?= [\p{Lu}“])/gu, raise);
  return lines.map((l) => ({ ...l, text: accented(mark(l.text.replace(/\s+/g, " ").trim())) })).filter((l) => plain(l.text).trim());
}

/** The page's lines from top to bottom in each column. A designed page is drawn layer by layer, its headings after all
 *  the text (a list of myths came before the words "Common misconceptions"), and a scan's recognized text may end with
 *  the page's top: a block drawn after one it stands over goes before it. Columns keep the order they are drawn in. */
function topDown(lines: Line[], body: number, typical: number): Line[] {
  type Block = { x: number; end: number; y: number; foot: number; size: number; lines: Line[] };
  const out: Block[] = [];
  /** `a` stands over `b` in its column: over half of the narrower one, or, in larger letters, over any of it. */
  const over = (a: Block, b: Block) => a.foot - b.y > Math.max(a.size, b.size) * 0.7 && Math.min(a.end, b.end) - Math.max(a.x, b.x) > (a.size > b.size * 1.1 ? 0 : Math.min(a.end - a.x, b.end - b.x) / 2);
  /** The page's foot, drawn before the text: all that is drawn later stands well over it. */
  const feet = new Set(lines.filter((f, n) => lines.slice(n + 1).every((l) => Math.abs(l.y - f.y) < 2 || l.y - f.y > typical * 1.5) &&
    // Not a column's last line, under the lines drawn before it.
    !lines.slice(0, n).some((l) => l.y > f.y + 2 && l.y - f.y < typical * 3 && Math.min(l.end, f.end) > Math.max(l.x, f.x))));
  let cur: Block | undefined;
  const place = () => {
    // A chart's labels are small, and in no order.
    const at = cur && cur.size >= body * 0.9 && cur.lines.some((l) => /\p{L}{3}/u.test(plain(l.text))) ? out.findIndex((o) => feet.has(o.lines[0]!) || over(cur!, o)) : -1;
    if (cur) out.splice(at < 0 ? out.length : at, 0, cur);
  };
  for (const l of lines) {
    const one = { x: l.x, end: l.end, y: l.y, foot: l.y, size: l.size, lines: [l] };
    if (cur && over({ ...cur, size: l.size }, one) && cur.foot - l.y <= Math.max(typical, l.size) * 1.4) {
      Object.assign(cur, { x: Math.min(cur.x, l.x), end: Math.max(cur.end, l.end), foot: l.y, size: Math.max(cur.size, l.size) });
      cur.lines.push(l);
    } else (place(), (cur = one));
  }
  place();
  return out.flatMap((o) => o.lines);
}

/** A slide's short words set in columns ("sincere" beside "-ity", three rows or more), a row to a line: a file may draw
 *  each column by itself. */
function cellRows(lines: Line[]): Line[] {
  const rows: Line[][] = [];
  for (const l of [...lines].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0]!.y - l.y) < 1 && row[0]!.size === l.size) row.push(l);
    else rows.push([l]);
  }
  const under = (a: Line[] | undefined, b: Line[]) => !!a && a.length === b.length && a[0]!.size === b[0]!.size && a[0]!.y - b[0]!.y < b[0]!.size * 1.6 && b.every((l, k) => Math.abs(l.x - a[k]!.x) < 4);
  const out = [...lines];
  for (let i = 0, end; i < rows.length; i = end) {
    for (end = i + 1; end < rows.length && under(rows[end - 1], rows[end]!); end++);
    const table = rows.slice(i, end);
    if (table.length < 3 || table[0]!.length < 2 || table.flat().some((l) => l.code || !/[\p{L}\p{N}]/u.test(plain(l.text)) || plain(l.text).length > 24 || BULLET.test(plain(l.text)) || NUMBER.test(plain(l.text)))) continue;
    const at = Math.min(...table.flat().map((l) => out.indexOf(l)));
    const joined = table.map((r) => ({ ...r[0]!, text: r.map((l) => l.text).join(" "), end: r.at(-1)!.end, spaced: true }));
    out.splice(at, 0, ...joined);
    for (const l of table.flat()) out.splice(out.indexOf(l), 1);
  }
  return out;
}

/** A slide's lines box by box, each box's from the top down: a file may draw a box's last line first, and two boxes'
 *  lines in turn. The line set largest, over all the others, is the slide's title and its one heading. */
function slideLines(lines: Line[], body: number, unread = false): Line[] {
  if (!unread) lines = cellRows(lines);
  const boxes: Line[][] = [];
  const under = (a: Line, b: Line) => a.size === b.size && !a.code === !b.code && a.y - b.y > a.size * 0.8 && a.y - b.y < a.size * 1.5 && Math.min(a.end, b.end) > Math.max(a.x, b.x);
  // A formula's parts keep to what they were drawn with.
  const worded = (l: Line) => /\p{L}{3}/u.test(plain(l.text));
  let cur: Line[] | undefined;
  for (const l of lines) (cur = (!worded(l) && cur && Math.abs(cur.at(-1)!.y - l.y) <= l.size * 2 ? cur : boxes.find((b) => under(b.at(-1)!, l))) ?? boxes[boxes.push([]) - 1]!).push(l);
  for (const b of boxes.filter((b) => worded(b[0]!))) {
    const over = boxes.find((o) => o !== b && under(o.at(-1)!, b[0]!));
    if (over) over.push(...boxes.splice(boxes.indexOf(b), 1)[0]!);
  }
  // One word to a line, or a pair set apart, flush left: a list its author laid out. (Of a page with letters that
  // can't be read, only whole lines are kept: short ones apart would go.)
  if (!unread) for (const b of boxes) if (b.length > 2 && b.every((l) => !l.code && Math.abs(l.x - b[0]!.x) < 2 && !BULLET.test(plain(l.text))) && b.filter((l) => !plain(l.text).includes(" ") || (l.spaced && plain(l.text).length <= 40)).length * 2 > b.length) for (const l of b) l.beside = true;
  const words = lines.filter(worded);
  const title = boxes.find((b) => worded(b[0]!) && !b[0]!.code && b[0]!.size >= body * 1.15 && words.every((l) => b.includes(l) || (l.y < b[0]!.y && (l.size < b[0]!.size || / = /.test(plain(l.text))))));
  const named = title && title.length <= 3 ? title : [];
  const rest = boxes.filter((b) => b !== named).flat().map((l, i, all) => ({ ...l, beside: l.beside || i > 0 && (l.x > all[i - 1]!.end || l.end < all[i - 1]!.x), head: l.head ?? (named.length ? 0 : undefined) }));
  return [...named.map((l) => ({ ...l, head: 1 })), ...rest];
}

/** The usual distance from one line to the next, across the whole document: a short page can't tell. With `inside` (the
 *  text's size), the one within a paragraph, the commonest step down from a full line of the text: in a handout of short
 *  points most steps are between points, and a double-spaced report's notes are set close. */
function lineGap(pages: Line[][], inside = 0): number {
  if (inside) pages = pages.map((lines) => lines.filter((l) => Math.abs(l.size - inside) <= inside * 0.1));
  const long = pages.flat().map((l) => (isBlock(l.text) ? 0 : plain(l.text).length)).sort((a, b) => a - b);
  const full = (long[Math.floor(long.length * 0.9)] ?? 0) * 0.8;
  // A table or formula the page reader read (D125) is one line standing for many, so its gaps don't count.
  const gaps = pages.flatMap((lines) => lines.slice(1).map((l, i) => (isBlock(l.text) || isBlock(lines[i]!.text) || (inside && plain(lines[i]!.text).length < full) ? 0 : lines[i]!.y - l.y))).filter((g) => g > 0 && !(inside && g > inside * 3)).sort((a, b) => a - b);
  if (!inside) return gaps[Math.floor(gaps.length / 2)] ?? 12;
  const count = new Map<number, number>();
  for (const g of gaps) count.set(Math.round(g), (count.get(Math.round(g)) ?? 0) + 1);
  return gaps.length < 5 ? Infinity : gaps.reduce((a, g) => (count.get(Math.round(g))! > count.get(Math.round(a))! ? g : a));
}

/** Words read off a page's picture, with its code as the file has it in place of the same letters, which come without their lines. */
function codeBack(words: string, blocks: string[]): string {
  const letters = (s: string) => s.replace(/[\s\\]/g, "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
  const places = Array.from(words.matchAll(/[^\s\\]/g), (m) => m.index);
  // Each example takes its own letters: two of the same words differ only by their lines.
  let left = letters(words);
  const cuts = blocks.flatMap((block) => {
    const code = letters(block.replace(/^```.*\n|\n```$/g, ""));
    const at = code.length < 8 ? -1 : left.indexOf(code);
    if (at < 0) return [];
    left = left.slice(0, at) + " ".repeat(code.length) + left.slice(at + code.length);
    return [{ block, from: places[at]!, to: places[at + code.length - 1]! + 1 }];
  });
  for (const { block, from, to } of cuts.sort((a, b) => b.from - a.from)) words = [words.slice(0, from).replace(/(?:^|\n)#+ *$/, "").trimEnd(), block, words.slice(to).trimStart()].filter(Boolean).join("\n\n");
  return words;
}

/** What a page left empty says of itself, a tracking font's filler ("a1111111111"), and a page number between dashes ("- 2 -"). */
const BLANK = /^(?:(?:this page (?:is |was |has been )?)?(?:intentionally (?:left )?blank|blank intentionally)\.?|[a-z](\d)\1{7,}|[-–—] ?\d{1,4} ?[-–—])$/i;

/** Running heads and feet ("2  Chapter 1  Introduction", "Section 1.1 What Is AI?  3", a bare page
 *  number): the first or last line of a page, set apart from the text, that is a page number, starts
 *  or ends with one, or comes back on other pages. One set larger than the text (a guide's "Solved
 *  VALUES GUIDE 7", its name in bold) is one only when it comes back on three pages or more: a
 *  heading alone at a page's foot is set large too. One that stands in the middle of pages as well, or tops a
 *  slide (`deck`), is a title, however often it comes back ("Weaknesses" of one method after another). */
function dropRunning(pages: Line[][], body: number, typical: number, deck = false, again = false): Line[][] {
  // Numbers left out: the contents pages' foot has no page number, the others' do.
  const key = (l?: Line) => (l ? plain(l.text) : "").replace(/\d+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const count = (keys: string[]) => keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>());
  const top = (p: Line[]) => p.reduce<Line | undefined>((a, l) => (!a || l.y > a.y ? l : a), undefined);
  const bottom = (p: Line[]) => p.reduce<Line | undefined>((a, l) => (!a || l.y < a.y ? l : a), undefined);
  const heads = count(pages.map((p) => key(top(p))));
  const feet = count(pages.map((p) => key(bottom(p))));
  const mids = count(pages.flatMap((p) => p.filter((l) => l !== top(p) && l.size > body * 1.1).map(key)));
  const titled = (l: Line) => deck || (mids.get(key(l)) ?? 0) * 2 >= heads.get(key(l))!;
  const number = /^(?:page\s*)?\d{1,4}(?:\s*(?:of|\/)\s*\d*)?$/i;
  // A number that counts up with the pages is a page number, however near the text it stands.
  const ahead = (l: Line | undefined, n: number) => (l && number.test(plain(l.text)) ? String(Number(plain(l.text).match(/\d+/)) - n) : "");
  const counting = count(pages.flatMap((p, n) => [ahead(top(p), n), ahead(bottom(p), n)]));
  // A page number, or a front-matter one ("viii"), at either end of the line.
  const folio = /^(?:\d{1,4}|[ivxlc]{1,6})\s|\s(?:\d{1,4}|[ivxlc]{1,6})$/;
  // A line set the same on most pages is the printer's, not the text: a typesetting service's stamp in a page's
  // corner ("XSL• FO" over "RenderX" on each of JMIR's pages, read as a heading on all 21), a publisher's notice
  // turned up a margin ("This document is copyrighted by the American Psychological Association", "NIH-PA
  // Author Manuscript"), or a download line at a page's head or foot ("Version of Record at: …") (corpus run
  // 2026-11-28). The same to the letter, numbers too: "Figure 12 shows…" on every page is a figure's caption. A line
  // is one only when turned or among a page's first or last three: in the body, a label ("Worked example") or a
  // table's header row comes back on every page and is the text's.
  const same = (l: Line) => plain(l.text).replace(/\s+/g, " ").trim();
  // And only when it stands apart from the text: a stamp has more than a line's step between it (or the stamps
  // beside it) and the body, where a sentence the author ends every lesson on is a line of its paragraph (real-use
  // round 14: a handout lost that line on 15 of 24 pages).
  const edge = (p: Line[]) => {
    // Lines side by side are one: NICE's copyright line in two rows, with "Page 4 of" and "23" beside them.
    const byY = [...p].sort((a, b) => b.y - a.y).reduce<Line[][]>((rows, l) => (rows.at(-1) && rows.at(-1)![0]!.y - l.y < 1 ? rows.at(-1)!.push(l) : rows.push([l]), rows), []);
    const apart = (a: Line[] | undefined, b: Line[] | undefined) => !a || !b || a[0]!.y - b[0]!.y > typical * 1.5;
    let top = 0, foot = 0;
    for (let k = 1; k <= 3; k++) {
      if (k <= byY.length && apart(byY[k - 1], byY[k])) top = k;
      if (k <= byY.length && apart(byY.at(-k - 1), byY.at(-k))) foot = k;
    }
    return new Set([...byY.slice(0, top), ...(foot ? byY.slice(-foot) : [])].flat());
  };
  const candidates = pages.map((p) => {
    const ends = edge(p);
    // A short number is one only beside the "Page 4 of" it ends: any other is the text's ("50" crews on every page's plan).
    const total = (l: Line) => number.test(same(l)) && p.some((o) => /\bpage \d+ of$/i.test(same(o)) && Math.abs(o.y - l.y) <= typical * 1.5 && l.x >= o.x);
    return new Set(p.filter((l) => !isBlock(l.text) && (same(l).length >= 3 || total(l)) && (l.size === 0 || ends.has(l))));
  });
  const onPages = count(candidates.flatMap((c) => [...new Set([...c].map(same))]));
  const stamp = (l: Line, n: number) => pages.length >= 4 && candidates[n]!.has(l) && (onPages.get(same(l)) ?? 0) >= Math.max(4, pages.length * 0.6);
  // Under a running head stands another, the same on each page, or a name of some words with the page's number set apart
  // from it ("56  Psychology and the Real World"), or a printer's stamp ("Frm 00003"). Any other number that counts with
  // the pages is the text's own: a heading ("Lesson 3"), an answer ("Answer: 10", "10 square meters"), in columns too.
  const paged = (l: Line | undefined, n: number) => {
    if (!l) return [];
    const d = same(l).match(/(?<=\bFrm )\d{1,5}\b/) ?? (l.spaced && / .* /.test(same(l)) ? same(l).match(/^\d{1,4}(?= (?!\p{Ll})\p{L})|(?<!\b(?:[Aa]nswers?|[Ss]olutions?)\b.*)(?<=\p{L} )\d{1,4}$/u) : null);
    return [same(l), ...(d ? [`${key(l)}#${Number(d) - n}`] : [])];
  };
  // Small print at a page's very top or foot, in the same words at the same height on four pages, is the page's own, however
  // near the text it stands and wherever its number is ("Page ix | The Guide", "The Guide | Page x", a chapter's tab). A number
  // that doesn't count with the pages is the text's own ("Answer: 17", "Figure 2. Source: Census"), as is one after a single word ("Trial 2"), and a table's header row,
  // in step with the rows under it, comes back on every page too.
  const spots = (l: Line, n: number) => {
    const words = same(l).replace(/\bpage (?:\d+|[ivxlc]+)\b/gi, " ");
    const from = (d: string) => `#${Number(d) - n}`;
    const counted = words.replace(/^\d{1,4}(?= (?!\p{Ll})\p{L})/u, from).replace(/(?<!\b(?:answers?|solutions?|figure|table|exercise|example|problem|question)\b.*)(?<= .*\p{L} )\d{1,4}$/iu, from);
    return [...new Set([words, counted])].map((w) => `${w.replace(/(?![-−](?<!\S.)\d)[^\p{L}\d#]/gu, " ").replace(/ +/g, " ").trim().replace(/^(.+?)(?: \1)+$/, "$1")}|${Math.round(l.y)}`);
  };
  // Slides printed two to a page have a foot each: the same small words twice on a page, set to the right, over the
  // next slide's title or the page's number. At the left it is a problem's own line ("Round to two decimal places.").
  const twice = count(pages.flatMap((p) => [...new Set(p.filter((l) => l.size && l.size <= body * 0.85 && l.x > Math.min(...p.map((o) => o.x)) + body * 8 && p.some((o) => l.y - o.y > body * 10 && o.size === l.size && same(o) === same(l))).map(same))]));
  const slideFoot = (p: Line[], l: Line) => {
    const next = (twice.get(same(l)) ?? 0) >= 3 ? p.reduce<Line | undefined>((a, o) => (o.y < l.y - 1 && (!a || o.y > a.y) ? o : a), undefined) : undefined;
    return !!next && (next.size >= body * 1.15 || number.test(plain(next.text)));
  };
  const edges = pages.map((p, n) => p.filter((l) => l.size && l.size <= body * 0.85 && !isBlock(l.text) && /\p{L}.*\||^\d+\|/u.test(spots(l, n)[0]!) && (l.y >= top(p)!.y - body * 3 || l.y <= bottom(p)!.y + 2 || slideFoot(p, l))));
  const at = count(edges.flatMap((p, n) => [...new Set(p.flatMap((l) => spots(l, n)))]));
  const back = (l: Line, n: number) => Math.max(...spots(l, n).map((k) => at.get(k) ?? 0));
  const rows = count(edges.flatMap((p, n) => p.filter((l) => !/\bpage (?:\d|[ivxlc]+\b)/i.test(same(l)) && pages[n]!.some((k) => k.size === l.size && Math.abs(k.y - l.y) <= l.size * 2 && back(k, n) !== back(l, n))).flatMap((l) => spots(l, n))));
  const print = edges.map((p, n) => new Set(p.filter((l) => spots(l, n).some((k) => at.get(k)! >= 4 && (rows.get(k) ?? 0) * 2 < at.get(k)!))));
  const own = count(again ? pages.flatMap((p, n) => [...paged(top(p), n), ...paged(bottom(p), n)]) : []);
  const out = pages.map((page, n) => {
    const lines = page.filter((l) => again || (!stamp(l, n) && !BLANK.test(plain(l.text))));
    // Highest and lowest on the page, whatever order the file writes them in (Chromium and many
    // print-to-PDF tools write the head and the page number after the body).
    const byY = [...lines].sort((a, b) => b.y - a.y);
    const drop = new Set<Line>();
    const t = (l: Line) => plain(l.text);
    // A table or formula the page reader read (D125) is never a running head, though many pages start with one. A long
    // line that comes back on three pages or more is one too: a journal's citation line with its page number.
    const running = (l: Line | undefined, gap: number, seen: Map<string, number>, at: RegExp) => {
      const back = seen.get(key(l)) ?? 0;
      if (l && !isBlock(l.text) && t(l).length <= (back >= 3 ? 200 : 80) && (l.size <= body * 1.1 || (back >= 3 && !(seen === heads && titled(l)))) && !(deck && seen === heads && l.size >= body * 0.9) && ((counting.get(ahead(l, n) || "-") ?? 0) >= 3 || (gap > typical * 1.5 && (again ? l.size <= body * 1.1 && paged(l, n).some((k) => own.get(k)! >= Math.max(3, pages.length / 5)) && !!key(l) : at.test(t(l)) || number.test(t(l)) || back > 1)))) drop.add(l);
    };
    if (byY.length > 1) running(byY[0], byY[0]!.y - byY[1]!.y, heads, folio);
    const rest = byY.filter((l) => !drop.has(l));
    if (rest.length > 1) running(rest.at(-1), rest.at(-2)!.y - rest.at(-1)!.y, feet, number);
    return lines.filter((l) => !drop.has(l) && (again || !print[n]!.has(l)));
  });
  // A printer's crop marks and file name stand over the page's own head, which comes back on many pages: a section's
  // "Exercises" on a few.
  return again ? out : dropRunning(out, body, typical, deck, true);
}

// With the bullets of Word's symbol fonts, which read as private-use letters (Symbol's dot U+F0B7, Wingdings'
// square, arrow, check and diamond): left as they were, a list was one paragraph with a square before each item.
const BULLETS = "[•◦▪‣·●○■□–\uF0B7\uF0A7\uF0D8\uF0FC\uF076]";
const BULLET = new RegExp(`^${BULLETS}\\s*`);
const MARKED_BULLET = new RegExp(`^([\\uE000-\\uE005]*)${BULLETS}\\s*`);
/** A list item's hyphen, or its number or letter as printed: "1.", "2)", "(3)", "b.". */
const DASH = /^[-‐]\s+(?=\S)/;
const NUMBER = /^\(?(\d{1,3}|[a-z])[.)]\s+(?=\S)/;
/** Its second line is set in under its first. */
const hangs = (l: Line, lines: Line[]) => {
  const next = lines[lines.indexOf(l) + 1];
  return !!next && next.y < l.y && l.y - next.y < l.size * 2 && next.x - l.x > l.size * 0.5 && next.x - l.x < l.size * 4;
};
/** A hollow circle typed as the letter o: items that hang from it, and those level with them. */
function circles(lines: Line[]) {
  const o = lines.filter((l) => /^o\s+\S/.test(plain(l.text)));
  const hung = o.filter((l) => hangs(l, lines));
  if (hung.length > 1) for (const l of o) if (hung.some((h) => Math.abs(h.x - l.x) <= 3)) l.text = l.text.replace(/^([\uE000-\uE005]*)o\s+/, "$1◦ ");
}
/** Which of a page's lines start a numbered item: the next or the last number stands at the same place, or the item's
 *  own second line starts past its number. A sentence that wraps before "2." does neither. */
function numberedItems(lines: Line[]): Set<Line> {
  const seen = lines.flatMap((l) => {
    const n = plain(l.text).match(NUMBER)?.[1];
    return n ? [{ l, n: /\d/.test(n) ? Number(n) : n.charCodeAt(0) + 1000 }] : [];
  });
  return new Set(seen.filter((a) => hangs(a.l, lines) || seen.some((b) => Math.abs(a.n - b.n) === 1 && Math.abs(a.l.x - b.l.x) <= 3)).map((a) => a.l));
}
/** A section number before a heading's words: "1.1.1 Acting humanly", "2. Methods". */
const NUMBERED = /^\d+(?:\.\d+)*\.?\s+\p{L}/u;
/** All in bold or italic, an icon before it or not. */
const LABELLED = /^(?:[\uE100-\uF8FF]\s*)?(?:\uE000[^\uE000\uE001]+\uE001|\uE002[^\uE002\uE003]+\uE003)$/;
/** A footnote's first line: its number or mark, then its text. */
const FOOTNOTE = /^(?:(?:\d{1,3}|\*)\s|[∗†‡§])\s*\S/;

/** A contents entry's last line ends in its page number: "Beyond Happiness 8", "Methods . . . 12". */
const ENTRY = /\S[\s.·…]*(?:\s|[.·…]{4})\d{1,4}$/;
/** The row of dots in one, which no prose has, up to its page number ("vii" too). */
const LEADER = /\s*(?:[.·…]\s?){4,}\s*(?=[\uE000-\uE005]*(?:\d{1,4}|[ivxl]{1,6})[\uE000-\uE005]*$)/;

/** A contents page's entries from line `i`: three or more in a row, set close, or any with a row of dots, each a line or two
 *  ending in a page number and starting in capitals, as prose that wraps does not. One entry per
 *  list item, a section indented under its part as on the page (Tyler's Values Guide, 2026-11-22). */
function contents(lines: Line[], i: number, body: number, typical: number, words: Set<string>): { text: string; end: number } | null {
  const entries: Line[][] = [];
  let cur: Line[] = [];
  let end = i;
  for (let j = i; j < lines.length; j++) {
    const l = lines[j]!;
    const gap = j > i ? lines[j - 1]!.y - l.y : 1;
    if (gap <= 0 || gap > typical * (!cur.length && LEADER.test(l.text) ? 3 : 1.4) || isBlock(l.text) || l.code || (body && l.size < body * 0.9)) break;
    if (!cur.length && /^\p{Ll}/u.test(plain(l.text))) break;
    cur.push(l);
    if (ENTRY.test(plain(l.text)) || LEADER.test(l.text)) {
      entries.push(cur);
      cur = [];
      end = j + 1;
    } else if (cur.length > 1) break;
  }
  if (!entries.length || (entries.length < 3 && !entries.every((e) => LEADER.test(e.at(-1)!.text)))) return null;
  const xs = [...new Set(entries.map((e) => Math.round(e[0]!.x)))].sort((a, b) => a - b).filter((x, n, a) => n === 0 || x - a[n - 1]! > 2);
  const depth = (x: number) => Math.min(xs.filter((s) => x >= s - 2).length - 1, 2);
  const text = entries.map((e) => "  ".repeat(depth(e[0]!.x)) + "- " + e.map((l) => l.text).reduce((a, t) => join(a, t, words)).replace(LEADER, " ").replace(/ {2,}/g, " ")).join("\n");
  return { text, end };
}

/** The heading that starts at line `i`, and the line after it. Lines set clearly larger than the body text, then body
 *  text, are one (the outline's); one that wraps is joined. Large text not followed by body text, or by a smaller heading
 *  that is, is a figure's labels. A numbered heading ("1.1.1 Acting humanly") may be set only a little larger, often in
 *  bold. On a page the page reader read (D346), a heading is what it saw as one, whatever its size: a heading set in the
 *  body's size in bold is found, a large pull quote is not. */
function headAt(lines: Line[], i: number, body: number): { text: string; end: number } | null {
  const l = lines[i]!;
  // All in bold over plain text, numbered and apart from the text above or short after a sentence's end: a heading in the text's own size.
  const own = (o?: Line) => !!o && l.head === undefined && Math.abs(o.size - body) <= body * 0.1 && /^\uE000[^\uE001]+\uE001$/.test(o.text);
  const prev = lines[i - 1];
  const above = prev ? prev.y - l.y : Infinity;
  const short = !!prev && above > 0 && (!prev.text.includes(B) || above > l.size * 3) && /[.!?”"’)]$/.test(plain(prev.text)) && plain(l.text).length < 60 && /^\p{Lu}(?=.*\p{L}{3}).*[^.,;:—]$/u.test(plain(l.text)) && !CAPTION.test(plain(prev.text));
  if (own(l) && (short || (/^\d+\.[\d.]*\s+\p{L}/u.test(plain(l.text)) && (above < 0 || above > l.size * 1.5)))) {
    let end = i + 1;
    // Bold beside it or above is the next cell of a table's header, not its second line.
    while (own(lines[end]) && lines[end]!.y < lines[end - 1]!.y && lines[end - 1]!.y - lines[end]!.y < l.size * 1.5) end++;
    const text = lines.slice(i, end).map((x) => plain(x.text)).reduce((a, t) => a + lineBreakSpace(a, t) + t);
    if (lines[end] && !lines[end]!.text.startsWith(B) && text.length <= 200 && !ENTRY.test(text)) return { text, end };
  }
  if (!(l.head === undefined ? body && (l.size >= body * 1.15 || (l.size >= body * 1.05 && (NUMBERED.test(plain(l.text)) || (!!l.font && /^\p{Lu}.*\p{Ll}{3}/u.test(plain(l.text)))))) : l.head)) return null;
  // A slide's points are set as large as a heading, and so may the authors' addresses be.
  const point = (o: Line) => !l.head && (o.marked || BULLET.test(plain(o.text)));
  if (point(l)) return null;
  let end = i + 1;
  while (end < lines.length && !point(lines[end]!) && lines[end]!.y <= lines[end - 1]!.y + 2 && (l.head ? lines[end]!.head === l.head : lines[end]!.size === l.size && (l.size >= body * 1.15 || lines[end]!.font === l.font))) end++;
  const text = lines.slice(i, end).map((x) => plain(x.text)).reduce((a, t) => a + lineBreakSpace(a, t) + t).replace(/^[.,;:]+\s+/, "");
  // "TIP": the word of an icon beside the text, in the IRS's guides. "104 kcals": an amount off a chart.
  if (text.length > 150 || !/\p{L}{3}/u.test(text) || text === "TIP" || /^(?!1?\d )\d[\d.,]*(?:(?<=\d{2}) )?\p{Ll}+$/u.test(text)) return null;
  // "CHAPTER 1" over the chapter's name is a label, not a heading of its own.
  const next = lines[end];
  // One set only a little larger over a line as large is no heading but a list's: a guide's authors and where they work.
  const over = () => !next || (next.size !== l.size || l.size >= body * 1.15) && (Math.abs(next.size - body) <= body * 0.1 || (next.size > l.size && / /.test(text) && /^\d{1,2}$/.test(plain(next.text))) || (next.size < l.size * 0.8 && plain(next.text).length > 40) || (next.size < l.size && !LABEL.test(text) && (point(next) || !!headAt(lines, end, body))));
  return l.head || (!/^www\.|[.,;:<>]$/.test(text) && over()) ? { text, end } : null;
}

/** A paragraph as laid out. `aside`: set in another size than the text (a caption, a pull quote), so the text goes on
 *  past it. `jump`: opens a page or a column, or stands below a picture's height of space. */
interface Para {
  text: string;
  note: boolean;
  aside?: boolean;
  jump?: boolean;
  /** Where it stands on its page: from its first line to its last. */
  box?: Box;
}

/** Text no sentence ends on: a small word ("Plihal and"), or inside a bracket ("(Corvalan et al.,"). */
const UNFINISHED = / (?:and|or|the|an?|of|in|to|with|by|for|from|that|which)$|\([^()]*$/;
/** Where a line would end had its next line's first word followed on it. */
const reach = (l: Line, next: Line) => l.end + l.size * 0.25 + (plain(next.text).match(/^\S+/)?.[0].length ?? 0) * ((next.end - next.x) / Math.max(1, plain(next.text).length));
/** How far right the text around each line runs, in its column and size: the farthest end that its lines broken in
 *  the middle of a sentence, whose next word didn't fit, allow. */
function edges(lines: Line[]): Map<Line, number> {
  const columns: Line[][] = [];
  lines.forEach((l, i) => (i && lines[i - 1]!.y > l.y && columns.at(-1)!.some((o) => o.end > l.x && l.end > o.x) ? columns.at(-1)!.push(l) : columns.push([l])));
  return new Map(columns.flatMap((column) => [...new Set(column.map((l) => l.size))].flatMap((size) => {
    const same = column.filter((l) => l.size === size);
    const wraps = same.filter((_, i) => same[i + 1] && /^\p{Ll}/u.test(plain(same[i + 1]!.text)));
    if (wraps.length < 3) return [];
    const limit = wraps.map((l) => reach(l, same[same.indexOf(l) + 1]!)).sort((a, b) => a - b)[Math.floor(wraps.length / 5)]!;
    const edge = Math.max(0, ...same.map((l) => l.end).filter((end) => end <= limit));
    // Not a table's cell, with another beside it, or a name in the margin of what it says.
    return same.filter((l) => l.x > Math.min(...wraps.map((w) => w.x)) - size * 4 && !column.some((o) => o.x > l.end && Math.abs(o.y - l.y) < 2)).map((l): [Line, number] => [l, edge]);
  })));
}

/** A table's row: four cells or more, half of them numbers, signs or a letter, with no sentence's or reference's commas. */
const tableRow = (l: Line) => {
  const cells = plain(l.text).trim().split(/\s+/);
  return cells.length >= 4 && !cells.some((c) => /[,;]$/.test(c)) && cells.filter((c) => !/\p{L}{2}/u.test(c)).length * 2 >= cells.length;
};

/** A term in bold that opens its paragraph: "**Concept map**—", "**Note:**". */
const RUN_IN = /^\uE000\p{Lu}[^\uE001]{2,60}(?:[:.—–] ?\uE001|\uE001 ?[:.—–])/u;
// Join lines into paragraphs: a vertical gap clearly larger than the document's
// typical line spacing (or a jump upwards, i.e. a new column) starts a paragraph.
function paragraphs(lines: Line[], body = 0, typical = 12, words = new Set<string>(), blocks: string[] = [], over = new Set<number>()): Para[] {
  const out: Para[] = [];
  let para = "";
  /** The open paragraph is a footnote: a sentence running onto the next page joins the one above them. */
  let inNote = false;
  let aside = false, jump = false;
  let box: Box | undefined;
  const push = () => {
    // A sentence that starts with "#" or ">" (a comment or a prompt quoted in the text) is still a sentence, a list's item too (">100 days").
    if (para) out.push({ text: para.replace(/^( *(?:- |\(?\w{1,3}[.)] )?[\uE000-\uE003]*)(#{1,6}\s|>)/gm, "$1\\$2"), note: inNote, aside, jump, box });
    para = "";
    inNote = false;
  };
  let skip = 0;
  /** Where the open list item's text starts, while one is open. */
  let item: number | null = null;
  /** Where the bullet or number of the open item starts, and of each item it is under. */
  let list: number[] = [];
  /** Where the open paragraph's first line starts. */
  let start = 0;
  circles(lines);
  const numbered = numberedItems(lines);
  const edge = edges(lines);
  /** The open paragraph is set narrower than the text around it (beside a picture, in a table's cell). */
  let narrow = false;
  lines.forEach((l, i) => {
    if (skip > i) return;
    const gap = i === 0 ? 0 : lines[i - 1]!.y - l.y;
    // More than a line's step; lines set larger than the text (a pull quote, a slide) stand further apart.
    const far = typical * 1.4 * Math.max(1, i === 0 || !body ? 1 : Math.min(l.size, lines[i - 1]!.size) / body);
    const line = plain(l.text);
    // A table or formula the page reader read stands alone (D125).
    if (isBlock(line)) {
      push();
      out.push({ text: line, note: false });
      item = null;
      return;
    }
    // Lines of code, one under the other, are one block: each line kept, indented by how far in it
    // starts, a wider gap a blank line. A typewriter word alone on a line in the middle of a
    // sentence is that sentence's.
    if (l.code && !(para && gap > 0 && gap <= far && !/[.!?:;]$/.test(plain(para)))) {
      let j = i + 1;
      while (j < lines.length && lines[j]!.code && lines[j]!.y < lines[j - 1]!.y) j++;
      const rows = lines.slice(i, j);
      const left = Math.min(...rows.map((r) => r.x));
      const pitch = Math.min(...rows.slice(1).map((r, n) => rows[n]!.y - r.y));
      const code = rows.map((r, n) => (n > 0 && rows[n - 1]!.y - r.y > pitch * 1.6 ? "\n" : "") + " ".repeat(Math.round((r.x - left) / (r.code!.cw || l.code!.cw || 1))) + r.code!.raw.trimEnd()).join("\n");
      const fence = code.includes("```") ? "````" : "```";
      push();
      out.push({ text: `${BLOCK}${blocks.push(`${fence}\n${code}\n${fence}`) - 1}${BLOCK_}`, note: false });
      item = null;
      skip = j;
      return;
    }
    if (!para || gap > far || gap < 0) {
      const toc = contents(lines, i, body, typical, words);
      if (toc) {
        push();
        out.push({ text: toc.text, note: false });
        item = null;
        skip = toc.end;
        return;
      }
    }
    // The rest of a sentence is none, though an icon or a number in it is set large.
    const runsOn = !!para && gap > 0 && gap <= far && /^(?:\p{Ll}{2}|a\s)/u.test(line) && !/[.!?:;]$/.test(plain(para));
    const head = runsOn ? null : headAt(lines, i, body);
    if (head) {
      push();
      // A caption set like one is still a caption: its picture stands by its place.
      if (!l.head && CAPTION.test(head.text)) {
        const own = lines.slice(i, head.end);
        out.push({ text: `${B}${head.text}${B_}`, note: false, box: { l: l.x, r: Math.max(...own.map((o) => o.end)), t: l.y + l.size, b: own.at(-1)!.y } });
      } else out.push({ text: `${l.size >= body * 1.6 || over.has(l.size) ? "##" : "###"} ${head.text}`, note: false });
      item = null;
      skip = head.end;
      return;
    }
    // A hyphen opens an item only where a line starts further in or out than the one before, or a step below it: in a
    // sentence it is a dash the line broke before.
    const dash = DASH.test(line) && i > 0 && (Math.abs(l.x - lines[i - 1]!.x) > 4 || gap > typical * 1.2 || DASH.test(plain(lines[i - 1]!.text)));
    const number = numbered.has(l);
    // So is a sentence's – at the start of its next line, where the lines around it have none.
    const wrapped = !!para && /^–\s/.test(line) && gap > 0 && gap <= typical * 1.2 && Math.abs(l.x - lines[i - 1]!.x) <= 4 && /[\p{L}\d),”’]$/u.test(plain(para)) && ![lines[i - 1], lines[i + 1]].some((o) => o && /^–/.test(plain(o.text)));
    const bullet = number || dash || (!wrapped && BULLET.test(line) && line.replace(BULLET, "").length > 0);
    // A footnote starts with its mark, or is small print set apart at the foot of the page, below
    // the text (its mark read as a raised number): a sentence running onto the next page skips it.
    const small = (o: Line) => o.size <= body * 0.85;
    // Set only a little smaller than the text, its raised number says so.
    const note = !!body && ((!!l.marked && l.size < body * 0.96) || (small(l) && FOOTNOTE.test(line)) || (small(l) && i > 0 && !small(lines[i - 1]!) && gap > far && lines.slice(i).every(small)));
    // A list item goes on while its lines start past its bullet; a line back at the margin ends it, and so does a new
    // sentence set in like it whose next line is back there: the first line of the paragraph after the list.
    const [before, after, later] = [lines[i - 1], lines[i + 1], lines[i + 2]];
    const past = item !== null && !!after && after.y < l.y && after.x < item - 2 && !BULLET.test(plain(after.text)) && !numbered.has(after) && /[.!?:]$/.test(plain(para)) && /^\p{Lu}/u.test(line);
    const ended = item !== null && ((l.x < item - 2 && !runsOn) || past);
    // A book's paragraph starts with its first line indented: the lines around it start further left,
    // together, and the line before it ends a sentence. A list of references indents an entry's
    // second line instead ("hanging"), so the second line after it must start back at the margin too.
    const back = (o?: Line) => !!o && !!before && Math.abs(o.x - before.x) <= 2;
    const indent = !!body && item === null && !!before && gap > 0 && l.x - before.x > body * 0.8 && l.x - before.x < body * 4 && /[.!?:”"’)]$/.test(plain(before.text)) && back(after) && (!later || back(later) || later.y > after!.y || after!.y - later.y > typical * 1.4);
    // A reference's lines are set in under its first ("hanging"): one back at that first line's place is the next, and
    // so is the next one's number ("[2]").
    const cited = /^\[\d+\]\s/;
    const entry = (o: Line) => /[^\p{L},;-]$/u.test(plain(o.text));
    const hung = !!para && item === null && !!before && gap > 0 && Math.abs(l.x - start) <= 2 && (cited.test(line) && cited.test(plain(para)) ||
      (before.x - l.x > l.size * 0.5 && before.x - l.x < l.size * 4 && entry(before) && !/^\p{Ll}/u.test(line)));
    // A line all in bold or italic, well short of the full width, is the label over the text below it.
    const label = !!before && para === before.text && LABELLED.test(para) && !/^[\uE000\uE002]/.test(l.text) && plain(para).length < 60 && /\p{L}{3}/u.test(para) && !/[,;]$/.test(plain(para)) && !/^\p{Ll}/u.test(line);
    // So does a line that opens with a term in bold ("**Concept map**—"), after a sentence's end.
    const term = !!para && item === null && RUN_IN.test(l.text) && entry(before!) && !CAPTION.test(plain(para));
    // A line the next word would have fitted on was ended on purpose: a laid-out argument's premises, one to a line, a
    // short heading over its text. Prose never leaves that room before its last line.
    const room = !!para && gap > l.size * 0.5 && reach(before!, l) < (edge.get(before!) ?? 0) - l.size && before!.size === l.size;
    if (room && /^\p{Ll}/u.test(line)) narrow = true;
    const ends = room && !narrow && /^(?:["“‘(]|\d+\.\d[\d.]*\s+)?\p{Lu}/u.test(line) && !/[,;‐-]$|[ .]\p{Lu}\.$/u.test(plain(para)) && !UNFINISHED.test(plain(para)) && !(RUN_IN.test(l.text) && CAPTION.test(plain(para)));
    const address = !!l.marked && l.size > body * 1.1 && !/^\d+ /.test(line);
    const row = !!para && item === null && gap > l.size * 0.5 && tableRow(l) && tableRow(before!);
    if (gap < 0) list = [];
    while (bullet && list.length && l.x < list.at(-1)! + 4) list.pop();
    const text = address ? l.text.replace(/^\d+/, raise) : note && l.marked ? l.text.replace(/^(\d+)(?=[^\s\d])/, "$1 ") : !bullet || number ? l.text : "- " + l.text.replace(dash ? /^([\uE000-\uE005]*)[-‐]\s+/ : MARKED_BULLET, "$1");
    // An item under another is part of it: set in below it, with no blank line between (`chunks`, the Reader's text.ts,
    // cuts a long text only at one).
    if (bullet && list.length && para) {
      para += `\n${"    ".repeat(list.length)}${/^\(?[a-z(]/.test(plain(text)) && number ? "- " : ""}${text}`;
      list.push(l.x);
      item = l.x + 4;
      return;
    }
    if (i > 0 && (gap > far || gap < 0 || l.beside || bullet || note || ended || indent || hung || label || term || ends || row || address)) {
      push();
      if (!bullet) item = ended || gap > far || gap < 0 ? null : item;
      if (!bullet) list = [];
    }
    if (bullet) list = [l.x];
    // The lines under a number set flush with it are its own too.
    if (bullet) item = number && !(after && after.x > l.x + 4) ? null : l.x + 4;
    if (!para) narrow = false;
    if (!para) [inNote, start, aside, jump, box] = [note, l.x, !!body && Math.abs(l.size - body) > body * 0.1, i === 0 || gap < 0 || gap > typical * 4, { l: l.x, r: l.end, t: l.y + l.size, b: l.y }];
    else if (Math.abs(l.x - start) <= 2 && Math.abs(before!.x - start) <= 2 && !entry(before!)) start = -1; // a sentence going on at the margin: prose
    para = para ? join(para, text, words) : text;
    box = { l: Math.min(box!.l, l.x), r: Math.max(box!.r, l.end), t: box!.t, b: l.y };
  });
  push();
  return out;
}

/** Words seen inside lines across the document (not first or last on a line, where a break may cut
 *  them): what a word split at a line's end should be joined back into. */
function wordsOf(pages: Line[][]): Set<string> {
  const words = new Set<string>();
  for (const l of pages.flat()) for (const w of plain(l.text).toLowerCase().match(/[\p{L}\d]+(?:-[\p{L}\d]+)*/gu)?.slice(1, -1) ?? []) words.add(w);
  return words;
}

/** Joins a line to the paragraph before it. A word broken at the end with a hyphen ("intel-"
 *  "lectual") loses it, unless the document spells the word with one elsewhere ("fine-tuned"), or
 *  the hyphen follows a capital ("NP-complete"). A word broken with no hyphen in the text at all
 *  (some apps never write it) is joined when the whole word is used elsewhere and the piece is not.
 *  A bold or italic run's marks may sit around the break. */
function join(para: string, text: string, words: Set<string>): string {
  const p = plain(para);
  const left = p.match(/([\p{L}\d]+)-$/u)?.[1];
  const right = plain(text).match(/^[\p{L}\d]+/u)?.[0] ?? "";
  if (left !== undefined && right) {
    if (/[a-z]$/.test(left) && /^[a-z]/.test(right)) {
      // The two pieces, and the whole they are in: "leave-" "one-out".
      const both = [`${left}-${right}`, p.match(/[\p{L}\d-]+$/u)![0] + plain(text).match(/^[\p{L}\d]+(?:-[\p{L}\d]+)*/u)![0]];
      return both.some((w) => words.has(w.toLowerCase())) && !words.has((left + right).toLowerCase()) ? para + text : para.replace(/-([\uE000-\uE005]*)$/, "$1") + text;
    }
    return para + text;
  }
  const piece = p.match(/(?:^|[^\p{L}])(\p{Ll}{2,})$/u)?.[1];
  if (piece && /^\p{Ll}{2,}/u.test(right) && words.has(piece + right) && !words.has(piece)) return para + text;
  return para + lineBreakSpace(p, plain(text)) + text;
}

/** A face most of the text is set in (a deck all in bold) marks nothing: only a face used for some
 *  words is emphasis. */
/** What pdf.js can only read as lines (D125). Formulas: many glyphs set in math fonts (a paper's
 *  symbols in passing are a few dozen). Tables: three rows in a row with the same three or more
 *  columns, a column lining up by its left or right edge, short cells and a word among them (a
 *  page set in columns has long cells; a chart's axis has only numbers). Checked on the bake-off
 *  papers, books, a magazine, slides and a form. */
function structureOf(pages: Item[][]): Structure[] | undefined {
  const out: Structure[] = [];
  if (pages.flat().filter((i) => i.math && i.str.trim()).length >= 50) out.push("formulas");
  const table = pages.some((items) => {
    const rows = new Map<number, Item[]>();
    for (const i of items) if (i.str.trim() && i.size) rows.set(Math.round(i.y), [...(rows.get(Math.round(i.y)) ?? []), i]);
    let prev: { l: number; r: number; text: string }[] | undefined;
    let run: string[] = [];
    const lines = (cells: { l: number; r: number }[], at: { l: number; r: number }[]) => cells.every((c) => at.some((p) => Math.abs(c.l - p.l) < 4 || Math.abs(c.r - p.r) < 4));
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      const row = rows.get(y)!.sort((a, b) => a.x - b.x);
      const cells: { l: number; r: number; text: string }[] = [];
      for (const i of row) {
        const c = cells.at(-1);
        if (c && i.x - c.r <= i.size) Object.assign(c, { r: i.end, text: c.text + i.str });
        else cells.push({ l: i.x, r: i.end, text: i.str });
      }
      // The dots that lead from a row's name to its numbers are no words.
      for (const c of cells) c.text = c.text.replace(/(?: ?\.){4,}/, "");
      // A name on two lines ("1st" over "Quartile") goes on under its row.
      if (run.length && cells.length < 3 && cells.every((c) => c.text.trim().length <= 24) && lines(cells, prev!)) continue;
      const lined = !!prev && cells.length >= 3 && cells.length === prev.length && cells.every((c, k) => Math.abs(c.l - prev![k]!.l) < 4 || Math.abs(c.r - prev![k]!.r) < 4);
      const short = cells.every((c) => c.text.trim().length <= 24);
      run = lined && short ? [...run, ...cells.map((c) => c.text)] : short && cells.length >= 3 ? cells.map((c) => c.text) : [];
      prev = cells;
      if (run.length >= cells.length * 3 && run.some((t) => /\p{L}{2}/u.test(t))) return true;
    }
    return false;
  });
  if (table) out.push("tables");
  return out.length ? out : undefined;
}

/** A font whose letters have no names in the file reads as gibberish ("# $%! !"), a tenth of them or more lost as control
 *  characters: where a tenth of the file is set so, its text goes. Which pages lost words. */
function dropUnnamed(pages: Item[][]): boolean[] {
  const fonts = new Map<string, { drawn: number; read: number }>();
  let all = 0;
  for (const i of pages.flat()) {
    const f = fonts.get(i.font) ?? { drawn: 0, read: 0 };
    fonts.set(i.font, { drawn: f.drawn + i.letters, read: f.read + i.str.trim().length });
    all += i.letters;
  }
  const lost = new Set([...fonts].filter(([, f]) => f.read < f.drawn * 0.9).map(([name]) => name));
  if ([...lost].reduce((n, name) => n + (MATH_FONT.test(name.replace(/^.*\+/, "")) ? 0 : fonts.get(name)!.drawn), 0) < all * 0.1) return [];
  return pages.map((page) => {
    const gone = page.filter((i) => lost.has(i.font));
    for (const i of gone) i.str = "";
    return gone.reduce((n, i) => n + i.letters, 0) >= 5;
  });
}

function plainFaces(pages: Item[][]): void {
  const all = pages.flat();
  const chars = (f: (i: Item) => boolean | undefined) => all.reduce((n, i) => n + (f(i) ? i.letters : 0), 0);
  const total = chars(() => true);
  const bold = chars((i) => i.bold) > total * 0.4;
  const italic = chars((i) => i.italic) > total * 0.4;
  // A paper typed in Courier is prose, not code: nearly all of it is. A programming book can be half code by
  // the letter (the Chinese Pro Git is 46%: short sentences, long commands), and its code is still code.
  const mono = chars((i) => i.mono) > total * 0.7;
  if (bold || italic || mono) for (const i of all) {
    if (bold) i.bold = undefined;
    if (italic) i.italic = undefined;
    if (mono) i.mono = undefined;
  }
}

/** A raised mark, and the notes it names: "1-3" is 1, 2 and 3. One with a range of over 50, or none ("5-3"), names none. */
const CITED = /\uE010([^\uE011]+)\uE011/g;
const cited = (t: string) => {
  const parts = [...t.matchAll(/(\d+)(?: ?[–-] ?(\d+))?/g)].map(([, a, b]) => (b ? Array.from({ length: Math.min(Math.max(Number(b) - Number(a) + 1, 0), 51) }, (_, k) => String(Number(a) + k)) : [a!]));
  return parts.every((p) => p.length && p.length < 51) ? parts.flat() : [];
};

/** Footnotes as Markdown's: a mark in the text ("rational²") becomes `[^2]` when its page, or the
 *  next one (a paragraph joined across the break), has that note, and the note becomes `[^2]: …`.
 *  A mark with no note found stays as it was printed ("study¹²"), and so does a note no mark points to. */
function footnotes(paras: Para[][]): (text: string, page: number) => string {
  // A note has words, or a citation's or a result's letters ("Id.", "p. 12", "p < 0.05"): a figure's axis ("150 300 450 Badge amount") or a piece of a formula ("−pB 1 ∆") is none (F953).
  const label = (p: Para) => (p.note ? plain(p.text).match(/^(\d{1,3})\s+(?![\d.]+\s+[\d.]+\s|(?!<)\p{Sm})(?=.*(?:\p{L}{2}|\p{L}\. ?[\p{L}\d]|§|\b[pP] ?[<>≤≥]))[^\s).,;]/su)?.[1] : undefined);
  const defs = paras.map((page) => new Set(page.map(label).filter(Boolean)));
  const refs = paras.map((page) => new Set(page.filter((p) => !p.note).flatMap((p) => [...p.text.matchAll(CITED)].flatMap((m) => cited(m[1]!)))));
  return (text, page) => {
    const n = text.match(/^[\uE000-\uE005]*(\d{1,3})[\uE000-\uE005]*\s+/);
    if (n && defs[page]!.has(n[1]!) && (refs[page]!.has(n[1]!) || refs[page - 1]?.has(n[1]!)) && plain(text).startsWith(n[1]!)) {
      if (paras[page]!.some((p) => p.note && p.text === text)) text = `[^${n[1]}]: ` + text.slice(n[0].length);
    }
    return emphasis(text.replace(CITED, (mark, t: string, at: number) => {
      const has = (l: string) => defs[page]!.has(l) || defs[page + 1]?.has(l);
      const all = cited(t);
      if (!all.some(has)) return raise(t);
      return all.map((l) => (has(l) ? `[^${l}]` : raise(l))).join(",").replace(/(?<=\]),|,(?=\[)/g, "") + (/^\p{L}/u.test(text.slice(at + mark.length)) ? " " : "");
    }));
  };
}

/** The size most of the text is set in, each full page counting once: a guide's five pages of small references outweighed
 *  its text. Only whole lines count, three or more together, where they hold most of the text: a review's twelve pages of
 *  tables did too (month 4, MDPI). One or two alone are a heading, over text in narrow columns. */
function bodySize(pages: Item[][], least = 30): number {
  const share = new Map<number, number>();
  /** The size most of each page is set in. */
  const mains: number[] = [];
  let every = 0, whole = 0;
  for (const page of pages) {
    const runs: { n: number; last: Item }[] = [];
    for (const i of page.filter((i) => i.size && i.str.trim())) {
      const run = runs.at(-1);
      const on = run && i.size === run.last.size && Math.abs(i.y - run.last.y) < 1 && Math.abs(i.x - run.last.end) < i.size;
      if (on) Object.assign(run, { n: run.n + i.str.trim().length, last: i });
      else runs.push({ n: i.str.trim().length, last: i });
    }
    const all = runs.reduce((n, r) => n + r.n, 0);
    // A table's cells, three or more on a line, say nothing of how long the text's lines are.
    const row = new Map<number, number>();
    for (const { last } of runs) row.set(Math.round(last.y), (row.get(Math.round(last.y)) ?? 0) + 1);
    every += runs.reduce((n, r) => (r.n < least && row.get(Math.round(r.last.y))! >= 3 ? n : n + r.n), 0);
    const blocks: (typeof runs)[] = [];
    for (const r of runs.filter((r) => r.n >= least)) {
      const above = blocks.at(-1)?.at(-1)?.last;
      if (above?.size === r.last.size && Math.abs(above.y - r.last.y) < 3 * above.size) blocks.at(-1)!.push(r);
      else blocks.push([r]);
    }
    const sized = new Map<number, number>();
    for (const { n, last } of blocks.filter((b) => !least || b.length > 2).flat()) {
      whole += n;
      sized.set(last.size, (sized.get(last.size) ?? 0) + n);
      share.set(last.size, (share.get(last.size) ?? 0) + n / Math.max(all, 1000));
    }
    if (sized.size) mains.push([...sized].sort((a, b) => b[1] - a[1])[0]![0]);
  }
  if (least && (!whole || whole * 2 < every)) return bodySize(pages, 0);
  const top = [...share].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  // An index or references set smaller may fill more pages than the text before them (a book's sample).
  const text = mains.slice(0, Math.max(0, mains.indexOf(top)));
  return text.length >= 5 && text.length * 3 > mains.length && text.every((s) => s === text[0]) && text[0]! > top && text[0]! < top * 1.5 ? text[0]! : top;
}

/** A chapter opener's label above its name ("CHAPTER 1" over "INTRODUCTION"). */
const LABEL = /^(?:chapter|part|unit|lesson|lecture|module|section)\s+[\w.]+$/i;
/** "INTRODUCTION TO AI" as "Introduction to AI": a word in capitals reads as a word, short ones as an acronym. */
const unshout = (t: string) => (/\p{Ll}/u.test(t) ? t : t.replace(/\p{L}{4,}/gu, (w) => w[0] + w.slice(1).toLowerCase()).replace(/^\p{L}/u, (c) => c.toUpperCase()));

/** Page 1's largest lines, when they read as a title (a file with no title in its metadata). A
 *  chapter label set largest is joined to the name under it: "Chapter 1: Introduction". */
function titleFrom(first: Line[], body: number): string | undefined {
  // A chapter's number set larger than its name is not the title ("4" over "The Abstraction: The Process").
  if (first.length > 1) first = first.filter((l) => !/^\W*\d{1,3}\W*$/.test(plain(l.text)));
  const top = Math.max(0, ...first.map((l) => l.size));
  // Its first line, set as a heading and larger than all else there, if only a little: a transcript's.
  const opens = first[0]?.size === top && first.filter((l) => l.size === top).length === 1 ? headAt(first, 0, body)?.text.replace(/^[\p{Lu}\d]{2,10} \| /u, "") : undefined;
  if (!top || top < body * 1.15) return opens && !/[?&]\w=/.test(opens) ? opens : undefined;
  const at = first.findIndex((l) => l.size === top);
  const lines = [plain(first[at]!.text)];
  for (let i = at + 1; i < first.length && first[i]!.size === top; i++) lines.push(plain(first[i]!.text));
  let t = lines.reduce((a, l) => a + lineBreakSpace(a, l) + l).trim();
  const name = LABEL.test(t) ? first.slice(at + lines.length).find((l) => l.size >= body * 1.6) : undefined;
  if (name) t = `${unshout(t)}: ${unshout(plain(name.text))}`;
  return t.length >= 4 && t.length <= 200 ? t : undefined;
}

/** The title as the pages' running head has it, when page 1 sets its words in several sizes: "SCIENCE" of "THE SCIENCE OF
 *  LEARNING". In the text's own capitals, where the text names it. */
function headTitle(title: string | undefined, pages: Line[][], cover: string): string | undefined {
  const heads = pages.map((p) => plain(p.reduce<Line | undefined>((a, l) => (!a || l.y > a.y ? l : a), undefined)?.text ?? ""));
  const words: string[] = wordsIn(cover);
  const head = heads.find((h) => title && bare(h).length > bare(title).length && bare(h).includes(bare(title)) && wordsIn(h).every((w) => words.includes(w)) && heads.filter((o) => o === h).length >= 3);
  if (!head) return title;
  const named = new RegExp(head.replace(/[^\p{L}\p{N}\s]/gu, ".").replace(/\s+/g, "\\s+"), "giu");
  return pages.flat().map((l) => plain(l.text)).join(" ").match(named)?.find((t) => /^\p{Lu}.*\p{Ll}/u.test(t)) ?? head;
}

/** A title set in capitals, in the letters the pages after it use. */
function cased(title: string, pages: Line[][]): string {
  if (/\p{Ll}/u.test(title)) return title;
  const named = new RegExp(title.replace(/[^\p{L}\p{N}\s]/gu, ".").replace(/\s+/g, "\\s+"), "giu");
  return pages.slice(1, 4).flat().map((l) => plain(l.text)).join(" ").match(named)?.find((t) => /^\p{Lu}.*\p{Ll}/u.test(t)) ?? title;
}

/** An old journal's article has no title set larger: the lines in capitals over "By" and its author. */
function articleTitle(first: Line[]): string | undefined {
  const by = first.findIndex((l) => /^By \p{Lu}/u.test(plain(l.text)));
  let at = by;
  while (at > 0 && !/\p{Ll}/u.test(plain(first[at - 1]!.text)) && (at === by || !/^[IVXLC]+\. /.test(plain(first[at]!.text)))) at--;
  const title = by < 0 ? "" : first.slice(at, by).map((l) => plain(l.text)).join(" ").replace(/(\p{L})- (?=\p{L})/gu, "$1").replace(/^[IVXLC]+\. |\.$/g, "");
  return title.length > 10 ? title[0] + title.slice(1).toLowerCase() : undefined;
}

const NAME = /^(?!.*\p{Lu}{4})\p{Lu}[\p{L}.'’-]*(?: (?:\p{Lu}[\p{L}.'’-]*|v[ao]n|de[rnl]?|d[aiu]|l[ae]|el|al|bin)){1,4}(?<=\p{L}{2}\.?)$/u;
/** The authors page 1 lists right under its title: "By" one, or names parted by commas and marked with the numbers
 *  of where they work. Names set any other way (in a grid, over their addresses) are left alone: a wrong author is
 *  worse than none. */
function byline(first: Line[], title: string): string[] {
  const bare = (s: string) => plain(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const inTitle = (l?: Line) => !!l && bare(l.text).length > 3 && bare(title).includes(bare(l.text));
  let at = first.findIndex((l) => inTitle(l) && bare(title).startsWith(bare(l.text)));
  if (at < 0) return [];
  while (inTitle(first[at])) at++;
  // "(Extended Version)", under the title and no part of it.
  if (/^\([^()]{3,40}\)$/.test(plain(first[at]?.text ?? "").trim())) at++;
  // One writer alone over an address of theirs ("Satoshi Nakamoto", then "satoshin@gmx.com"): a place has none.
  const alone = plain(first[at]?.text ?? "").trim();
  if (NAME.test(alone) && /^\S+@\S+\.\w+$/.test(plain(first[at + 1]?.text ?? "").trim())) return [alone];
  let names: string[] = [];
  let text = "";
  // Two or more names alone on the line under the title ("Ada Bell and Tomas Reyes") need no marks.
  const pair = plain(first[at]?.text ?? "").split(/, and |, | and /);
  if (pair.length > 1 && pair.every((n) => NAME.test(n))) {
    // A long list goes on, on the line under it.
    const more = plain(first[at + 1]?.text ?? "").split(/, and |, | and /);
    return pair.length > 2 && more.length > 1 && more.every((n) => NAME.test(n)) ? [...pair, ...more] : pair;
  }
  // One name with a degree after it ("James M. Shikany, DrPH"), where "Silver Spring, MD" is a place.
  if (NAME.test(pair[0]!) && pair.length > 1 && pair.slice(1).every((d) => /^(?:Ph\.?D|Dr\.?P\.?H|M\.?D|Sc\.?D|Ed\.?D|M\.?P\.?H|M\.?Sc?|R\.?N|R\.?D)\.?$/.test(d)) && (/ \p{Lu}\. /u.test(pair[0]!) || !/^M[DS]$/.test(pair[1]!))) return pair.slice(0, 1);
  for (const [i, l] of first.slice(at, at + 8).entries()) {
    // A raised mark, already read as a footnote's, counts as one.
    text = `${text} ${plain(l.text.replace(/\uE010[^\uE011]*\uE011/g, "*"))}`.trim();
    const by = /^by /i.test(text);
    if (/\d{3}/.test(text) || (!by && !/\p{L}{2} ?[\d*†‡§∗¹²³]/u.test(text))) continue;
    const parts = text.replace(/^by /i, "").split(/ ?[\d*†‡§¶∗¹²³⁴-⁹, ]*(?:,|&| and )[\d*†‡§¶∗¹²³⁴-⁹, ]*(?:and )?/).map((n) => n.replace(/[\d*†‡§¶∗¹²³⁴-⁹ ]+$/, "")).filter(Boolean);
    if ((by || parts.length > 1) && parts.every((n) => NAME.test(n))) names = parts;
    if (by && names.length && !/(?:,|&|\band)$/.test(text) && !/^(?:,|&|and\b)/.test(plain(first[at + i + 1]?.text ?? ""))) break;
  }
  return names;
}

type PdfDocument = Awaited<ReturnType<typeof getDocument>["promise"]>;

async function pdfMeta(doc: PdfDocument): Promise<{ title?: string; author?: string }> {
  const meta = await doc.getMetadata().catch(() => null);
  const info = (meta?.info ?? {}) as { Title?: string; Author?: string };
  // The Info dictionary's Author, else the XMP creator list many publishers fill instead.
  const xmp = meta?.metadata?.get("dc:creator") as string | string[] | undefined;
  const author = info.Author?.trim() || [xmp ?? []].flat().map((a) => String(a).trim()).filter(Boolean).join(", ");
  // Printed to a file from Word or PowerPoint: a name in one word is the login of whoever printed it, unless page 1 says it too ("UNICEF").
  // So is one in small letters whatever made the file ("ongardie", on the Raft paper by Diego Ongaro).
  const printed = /^Microsoft \w+ - /.test(info.Title ?? "");
  const says = (line: string) => (printed ? line.split(/[^\p{L}\p{N}]+/u).includes(author) : (author.includes("-") ? line.toLowerCase() : line).split(/[^\p{L}\p{N}_-]+/u).includes(author));
  const login = (printed ? /^[\w.\\@-]+$/ : /^[a-z][a-z\d_-]+$/).test(author) &&
    !(await doc.getPage(1).then((p) => p.getTextContent()).catch(() => null))?.items.some((i) => "str" in i && says(i.str));
  return { title: visible(info.Title ?? "").trim() || undefined, author: login ? undefined : authorList([visible(author).replace(/\s+/g, " ")], { field: true }) };
}

/** Opens a PDF quietly (pdf.js warns on stdout about any damage it works around), refusing one it
 *  can't open with the next step. */
export function openPdf(data: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(data), ...pdfData, useSystemFonts: true, fontExtraProperties: true, verbosity: 0, isOffscreenCanvasSupported: false, isImageDecoderSupported: false });
  const promise = task.promise.catch((e: Error) => {
    if (e.name === "PasswordException") throw new Error("That PDF is locked with a password. Open it in Preview, enter the password, choose File › Export as PDF, and add the copy.");
    throw new Error("That file isn’t a readable PDF: it may be damaged or only partly downloaded. Download it again, or open it in Preview and choose File › Export as PDF.");
  });
  return { promise, destroy: () => task.destroy() };
}

/** A figure's or a table's caption, not a sentence that begins with one ("Figure 2 shows…"). */
const CAPTION = /^(?:F(?:ig(?:ure|\.)|IG(?:URE|\.))|T(?:able|ABLE)) ?\p{Lu}?\d[\w.–-]*(?:$|[:|]|(?<=\.)\s|\s+[\p{Lu}\d“"|:(–])/u;
/** A chart's axis: four numbers or more one after another, each as far from the last ("0", "300", "600", "900"), but not a
 *  count or a run of years. */
const axis = (run: Para[]) => {
  const n = run.map((p) => (/^[-−]?[\d,]*\.?\d+%?$/.test(plain(p.text)) ? Number(plain(p.text).replace("−", "-").replace(/[,%]/g, "")) : NaN));
  return n.some((_, k) => {
    const step = n[k + 1]! - n[k]!;
    return !!step && Math.abs(step) !== 1 && [1, 2].every((j) => Math.abs(n[k + j + 1]! - n[k + j]! - step) < Math.abs(step) / 100);
  });
};
/** A drawn figure's words (its labels, its axes' numbers) come in as loose lines, eight or more, beside its caption:
 *  one paragraph that says so, and each of them `aside`, for a sentence to run on past them. On a page with pictures it
 *  isn't called missing, unless they are a scrap among its words (one formula of a flow chart). Lines of a formula or
 *  of code are the text's own.
 *  A `scan`'s loose numbers are a table its recognizer read as it could: a line over them says so. */
function drawnLabels(page: Para[], pictures: Box[] = [], scan = false): Para[] {
  const out: Para[] = [];
  const caption = (p?: Para) => !!p && /^F/.test(plain(p.text)) && CAPTION.test(plain(p.text));
  const label = (p: Para) => plain(p.text).length <= 70 && !/^(?:#|- |<!--|[\uE000-\uE003]*(?:\d{1,3}|[a-z])[.)] )|\uE004|\p{Ll}{2}\)?[.,:;?!]$/u.test(p.text) && !isBlock(p.text) && !caption(p);
  const formula = (p: Para) => /[=∈{}\uF000-\uF8FF]|\S [<>≤≥≈∼≡+−×÷·∗] \S|\(\d+\.\d+\)$/u.test(p.text);
  for (let i = 0; i < page.length; i++) {
    let end = i;
    while (page[end] && label(page[end]!)) end++;
    // A footnote's short lines, last on the page, are not the figure's, nor a sentence cut short at either end.
    const long = (p: Para) => plain(p.text).length > 40;
    while (end > i && (page[end - 1]!.note || long(page[end - 1]!))) end--;
    const run = long(page[i]!) ? [] : page.slice(i, end);
    if ((run.length >= 8 && run.filter(formula).length < run.length / 4 && [page[i - 1], page[end], page[end + 1]].some(caption)) || axis(run)) {
      for (const p of run) p.aside = true;
      const boxes = run.flatMap((p) => p.box ?? []);
      const [l, r, b, t] = [Math.min(...boxes.map((x) => x.l)), Math.max(...boxes.map((x) => x.r)), Math.min(...boxes.map((x) => x.b)), Math.max(...boxes.map((x) => x.t))];
      const scrap = (p: Box) => p.l > l && p.r < r && p.t < t && (p.t + p.b) / 2 > b && (p.r - p.l) * (p.t - p.b) < ((r - l) * (t - b)) / 10;
      // A page's logo is no axis's chart.
      const own = (p: Box) => !axis(run) || (p.l < r && p.r > l && p.b < t && p.t > b);
      out.push({ text: `[${pictures.some((p) => !scrap(p) && own(p)) ? "The figure’s words" : "missing figure: it is in the original. Its words"}: ${run.map((p) => plain(p.text)).join(" · ")}]`, note: false, aside: true });
      i = end - 1;
    } else if (scan && run.length >= 8 && run.filter((p) => /\d.* .*\d/.test(p.text)).length > run.length / 2) {
      out.push({ text: "[a table in a scan: its numbers may be misread. It is in the original]", note: false, aside: true }, ...run);
      i = end - 1;
    } else out.push(page[i]!);
  }
  return out;
}

/** The page's figures among its text: each over its caption, or under one printed over it; one with no caption by it
 *  comes after the text. A page's figures all came last, so each stood over the next page's caption (month 4). */
function withFigures(page: Para[], figures: (Para & { box: Box })[]): Para[] {
  const out = [...page];
  const near = (a: Box, b: Box) => a.l < b.r && b.l < a.r && Math.max(a.b - b.t, b.b - a.t) < 40;
  const by = new Map<Para, Para>();
  for (const f of figures) {
    const all = page.filter((p) => p.box && CAPTION.test(plain(p.text)) && near(f.box, p.box));
    const c = all.find((p) => p.box!.t < f.box.b + 10) ?? all[0];
    if (c) by.set(f, c);
  }
  // A panel over another is that one's figure too.
  for (const f of [...figures].reverse()) {
    const next = by.has(f) ? undefined : figures.find((g) => by.has(g) && near(f.box, g.box));
    if (next) by.set(f, by.get(next)!);
  }
  for (const f of figures) {
    const c = by.get(f);
    if (!c) out.push(f);
    else if (f.box.b > c.box!.b) out.splice(out.indexOf(c), 0, f);
    else out.splice(out.findLastIndex((p) => p === c || by.get(p) === c) + 1, 0, f);
  }
  return out;
}

/** The PDF's author from its metadata alone, without reading its pages. */
export async function pdfAuthor(data: Uint8Array): Promise<string | undefined> {
  const task = openPdf(data);
  try {
    return (await pdfMeta(await task.promise)).author;
  } finally {
    await task.destroy();
  }
}

/** A PDF whose pages are images with no text layer: read with text recognition instead (D96). */
export class ScannedPdf extends Error {
  constructor() {
    super("This PDF is scanned pages with no text.");
  }
}

/** A table or formula the page reader found (D125), held in the text as BLOCK…BLOCK_ until the page is put together. */
const BLOCK = "\uE020", BLOCK_ = "\uE021";
const isBlock = (t: string) => new RegExp(`^${BLOCK}\\d+${BLOCK_}$`).test(t);

const inside = (i: Item, b: Box) => {
  const x = (i.x + i.end) / 2;
  const y = i.y + (i.size || 8) / 3;
  return x >= b.l - 2 && x <= b.r + 2 && y >= b.b - 2 && y <= b.t + 2;
};

/** Compare visible operators. An ASCII hyphen between letters in a word is punctuation. */
const operators = (text: string) => (text.normalize("NFC").match(/[=≠<>≤≥+−×÷⋅·]|(?<!\p{L}{2})-(?!\p{L}{2})/gu) ?? [])
  .map((op) => op === "-" ? "−" : op === "·" ? "⋅" : op);

function formulaKeepsText(latex: string, items: Item[]): boolean {
  let mathml: string;
  try {
    mathml = katex.renderToString(latex, { displayMode: true, output: "mathml", throwOnError: true, strict: "ignore" });
  } catch {
    return false;
  }
  const { document } = parseHTML(mathml);
  const counts = new Map<string, number>();
  for (const node of document.querySelectorAll("mo")) {
    for (const op of operators(node.textContent)) counts.set(op, (counts.get(op) ?? 0) + 1);
  }
  // A derivation may use the same operator several times, so compare occurrences.
  for (const item of items) {
    for (const op of operators(item.str)) {
      const count = counts.get(op) ?? 0;
      if (count === 0) return false;
      counts.set(op, count - 1);
    }
  }
  return true;
}

/** A page's items with each region's text taken out and one BLOCK item put where it started, and
 *  the Markdown each block stands for: a table built cell by cell from pdf.js's own reading of the
 *  text in each cell's box (its powers and bold kept), the reader's where pdf.js finds none; a formula
 *  as the reader's LaTeX unless pdf.js has text and the LaTeX fails to render or loses operators. */
function swapRegions(items: Item[], regions: Region[], blocks: string[], scan: boolean): Item[] {
  let out = items;
  const read = regions.some((r) => r.kind === "page");
  const parts = regions.filter((r) => r.kind !== "page");
  if (read) {
    // A page the reader read says which text is a heading; one it has not read leaves that to the size.
    const heads = parts.filter((r) => r.kind === "text" && r.head);
    out = out.map((i) => ({ ...i, head: heads.findIndex((h) => inside(i, h.box)) + 1 }));
    // And in what order its blocks are read: a designed page's text is often drawn in another. Text in
    // no block goes before the nearest block below it in its own column, where it sits: the reader
    // sometimes leaves a column's first paragraph out (BERT's page 4), and drawn after a block in the
    // other column it followed the whole page. With none below (a page number), or above every block
    // (a running head and its page number, which the reader boxes but Ore keeps no region for), it
    // stays with the text drawn before it, so the running-head rule still finds it on the page's first
    // line. Moving text above every block in place split the lines of an OCR'd book's page into short
    // paragraphs, even when limited to the page's first line. A space goes with the word before it.
    const top = parts.length ? Math.max(...parts.map((r) => r.box.t)) : Infinity;
    const below = (i: Item) => {
      const x = (i.x + i.end) / 2;
      let best = -1;
      parts.forEach((r, k) => {
        if (x >= r.box.l && x <= r.box.r && r.box.t <= i.y && (best < 0 || r.box.t > parts[best]!.box.t)) best = k;
      });
      return best;
    };
    let at = -1, last = -1;
    const order = out.map((i) => {
      if (!i.str.trim()) return last;
      const n = parts.findIndex((r) => inside(i, r.box));
      if (n >= 0) return (last = at = n);
      const b = i.y > top ? -1 : below(i);
      // Just before that block's own text, whichever the PDF drew first.
      return (last = b >= 0 ? b - 0.5 : at);
    });
    // Its order is trusted only where it never climbs back up a column, which reading never does: on
    // a two-column paper the reader's order is sometimes scrambled, and the PDF's own is right.
    const climbs = parts.some((r, k) => parts.slice(0, k).some((p) => r.box.b >= p.box.t - 1 && Math.min(r.box.r, p.box.r) - Math.max(r.box.l, p.box.l) > Math.min(r.box.r - r.box.l, p.box.r - p.box.l) / 2));
    if (!climbs && order.some((n, k) => k > 0 && n < order[k - 1]!)) {
      const sorted = out.map((i, k) => ({ i, n: order[k]!, k })).sort((a, b) => a.n - b.n || a.k - b.k);
      // A block ends its line: the next one starts a new one, wherever the PDF broke its lines.
      out = sorted.map((x, k) => (sorted[k + 1] && sorted[k + 1]!.n !== x.n ? { ...x.i, eol: true } : x.i));
    }
  }
  // A formula the reader found inside a table is one of its cells, read with the table.
  const within = (a: Box, b: Box) => (a.l + a.r) / 2 >= b.l && (a.l + a.r) / 2 <= b.r && (a.t + a.b) / 2 >= b.b && (a.t + a.b) / 2 <= b.t;
  const tables = regions.filter((r) => r.kind === "table");
  /** Where the block before this one ended, so a block the PDF has no text for lands after it. */
  let after = 0;
  for (let r of parts) {
    if (r.kind === "formula" && tables.some((t) => within(r.box, t.box))) continue;
    const ins = (i: Item) => !!i.str.trim() && !isBlock(i.str) && inside(i, r.box);
    const at = out.findIndex(ins);
    if (r.kind === "formula" && at >= 0 && !formulaKeepsText(r.latex, out.filter(ins))) {
      after = out.findLastIndex(ins) + 1;
      continue;
    }
    if (r.kind === "text" && r.math && at >= 0 && !scan && !gridOf(out.filter(ins))) {
      // A paragraph the reader read for its formulas (D392): its LaTeX takes the place of the
      // symbols set in a math font, and every other word stays the PDF's own.
      out = spliceMath(out, ins, r.text);
      after = out.findLastIndex(ins) + 1;
      continue;
    }
    if (r.kind === "text" && at >= 0 && !scan) {
      // A table the reader took for a block of text (F1021) is still one, built from the PDF's own words.
      const grid = r.head || r.caption ? undefined : gridOf(out.filter(ins));
      if (!grid) {
        after = out.findLastIndex(ins) + 1;
        continue;
      }
      r = { kind: "table", page: r.page, box: r.box, ...grid };
    }
    // Where the PDF has no text of its own (a scanned page, a table that is a picture), the reader's.
    // Prose only in a picture (a screenshot's words) stays in the picture; a scanned page is all picture.
    if (r.kind === "text" && !scan && !r.caption) continue;
    const md = r.kind === "formula" ? `$$\n${r.latex}\n$$` : r.kind === "table" ? table(r, out.filter(ins)) : r.head ? `### ${r.text.replace(/\s+/g, " ")}` : r.text;
    if (!md) continue;
    const mark: Item = { str: BLOCK + blocks.length + BLOCK_, letters: 0, x: r.box.l, y: r.box.t, end: r.box.r, size: 0, eol: true, font: "" };
    blocks.push(md);
    const from = at < 0 ? after : at;
    const kept = out.filter((i, n) => n < from || !ins(i));
    if (from > 0) kept[from - 1] = { ...kept[from - 1]!, eol: true };
    out = [...kept.slice(0, from), mark, ...kept.slice(from)];
    after = from + 1;
  }
  return out;
}

const wordsIn = (t: string) => t.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** The reader's inline formulas put into a paragraph in place of the PDF's own symbols for them. The
 *  reader's text is read as words and `$…$` formulas; its words are lined up with the PDF's words set in
 *  no math font (the longest common run). Each formula takes the stretch of the PDF between the words
 *  around it that runs from its first math-font item to its last, widened over brackets, signs and
 *  single italic letters beside them ("v(ω)"). A stretch that would take a word of the text, or a
 *  formula KaTeX can't draw, is left as the PDF has it; so is a paragraph whose words are not nine in
 *  ten the PDF's own. A full stop or comma after a formula stays the PDF's. */
function spliceMath(items: Item[], ins: (i: Item) => boolean, text: string): Item[] {
  // Words, formulas, and what stands between two formulas with no word (", " in "$p$, $q$").
  type Tok = { word: string } | { tex: string } | { sep: string };
  const toks: Tok[] = [];
  for (const part of text.split(/(\$[^$\n]+\$)/)) {
    if (/^\$[^$\n]+\$$/.test(part)) toks.push({ tex: part.slice(1, -1).trim() });
    else if (wordsIn(part).length) for (const word of wordsIn(part)) toks.push({ word });
    else if (part) toks.push({ sep: part });
  }
  const mine: { word: string; at: number }[] = [];
  items.forEach((i, at) => {
    if (ins(i) && !i.math) for (const word of wordsIn(plain(i.str))) mine.push({ word, at });
  });
  const theirs = toks.flatMap((t, k) => ("word" in t ? [{ word: t.word, k }] : []));
  // The longest common run of words, kept as their token's index → my item's index.
  const m = theirs.length, n = mine.length;
  const L = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let a = m - 1; a >= 0; a--) for (let b = n - 1; b >= 0; b--) L[a]![b] = theirs[a]!.word === mine[b]!.word ? L[a + 1]![b + 1]! + 1 : Math.max(L[a + 1]![b]!, L[a]![b + 1]!);
  const pair = new Map<number, number>();
  for (let a = 0, b = 0; a < m && b < n; ) {
    if (theirs[a]!.word === mine[b]!.word) pair.set(theirs[a++]!.k, mine[b++]!.at);
    else if (L[a + 1]![b]! >= L[a]![b + 1]!) a++;
    else b++;
  }
  if (!m || pair.size < m * 0.9 || pair.size < n * 0.7) return items;
  /** Text that can stand inside a formula: a math font's, a sign or bracket, or a single italic letter. */
  const notation = (i: Item) => i.math || !/\p{L}/u.test(plain(i.str)) || (i.italic && /^\s*\p{L}\s*$/u.test(plain(i.str)));
  const out = [...items];
  const first = items.findIndex(ins), last = items.findLastIndex(ins);
  for (let k = 0; k < toks.length; k++) {
    if (!("tex" in toks[k]!)) continue;
    // Formulas with no word between them stand for one stretch of the PDF, with what stands between them,
    // and a closing bracket after the last.
    let end = k;
    for (let j = k + 1; j < toks.length && !("word" in toks[j]!); j++) if ("tex" in toks[j]!) end = j;
    const trail = toks[end + 1] && "sep" in toks[end + 1]! ? ((toks[end + 1] as { sep: string }).sep.match(/^\s*[)\]}]+/)?.[0] ?? "") : "";
    const tex = (toks.slice(k, end + 1).map((t) => ("tex" in t ? `$$${t.tex}$$` : "sep" in t ? t.sep : "")).join("") + trail.trim()).replace(/\s+/g, " ").replace(/ ([,;.:!?)\]}])/g, "$1").replace(/([(\[{]) /g, "$1");
    let before = first - 1, next = last + 1;
    for (let j = k - 1; j >= 0; j--) if (pair.has(j)) { before = pair.get(j)!; break; }
    for (let j = end + 1; j < toks.length; j++) if (pair.has(j)) { next = pair.get(j)!; break; }
    k = end;
    const gap: number[] = [];
    out.forEach((i, at) => { if (at > before && at < next && ins(i)) gap.push(at); });
    // A math font's letter with no Unicode of its own reads as nothing, but still says a formula was there.
    const marks = gap.filter((at) => out[at]!.math);
    if (!marks.length || !draws(tex)) continue;
    let from = gap.indexOf(marks[0]!), to = gap.indexOf(marks.at(-1)!);
    if (gap.slice(from, to + 1).some((at) => !notation(out[at]!))) continue;
    while (from > 0 && notation(out[gap[from - 1]!]!) && !/^[\s.,;:!?]*$/.test(out[gap[from - 1]!]!.str)) from--;
    while (to < gap.length - 1 && notation(out[gap[to + 1]!]!) && !/^[\s.,;:!?]*$/.test(out[gap[to + 1]!]!.str)) to++;
    gap.slice(from, to + 1).forEach((at, g) => (out[at] = { ...out[at]!, str: g ? "" : tex, bold: undefined, italic: undefined, math: undefined, mono: undefined }));
    // What the text beside the formula repeats of it: a bracket the word before ends with ("as (": its
    // "("), or a bracket or number the word after starts with ("v(ω) denote": its ")"; "α < 0 indicates":
    // its "0").
    const body = tex.replace(/\$/g, "").replace(/[\s{}]+/g, "");
    const prev = out[gap[from]! - 1], after = out[gap[to]! + 1];
    if (prev && ins(prev) && !prev.math) {
      const tail = prev.str.match(/[^\p{L}\p{N}\s]+\s*$/u)?.[0].trim() ?? "";
      for (let c = 0; c < tail.length; c++) {
        if (body.startsWith(tail.slice(c))) {
          out[gap[from]! - 1] = { ...prev, str: prev.str.replace(/\s*$/, "").slice(0, -(tail.length - c)) + " " };
          break;
        }
      }
    }
    if (after && ins(after) && !after.math) {
      const lead = after.str.match(/^[^\p{L}]*/u)![0];
      for (let c = lead.length; c > 0; c--) {
        const bit = lead.slice(0, c).replace(/\s+/g, "");
        if (bit && !/\s/.test(lead[c - 1]!) && body.endsWith(bit)) {
          out[gap[to]! + 1] = { ...after, str: after.str.slice(c) };
          break;
        }
      }
    }
  }
  return out;
}

/** A linguist's glossed sentence is drawn a word at a time, each word's gloss under it before the next: read so, the
 *  sentence was nowhere. It becomes one block, the words on a line and each gloss under its word. */
function glosses(items: Item[], blocks: string[]): Item[] {
  /** Each item of a glossed sentence, the first with the block it becomes. */
  const taken = new Map<Item, Item | undefined>();
  const drawn = items.filter((i) => i.str.trim());
  /** The words from `k` on, set side by side on one level. */
  const level = (k: number) => {
    const first = drawn[k]!;
    let end = k + 1;
    while (drawn[end] && !drawn[end - 1]!.eol && drawn[end]!.size === first.size && Math.abs(drawn[end]!.y - first.y) < 1 && drawn[end]!.x >= drawn[end - 1]!.end - 1) end++;
    return { x: first.x, y: first.y, end, text: drawn.slice(k, end).map((i, n, all) => (n && i.x > all[n - 1]!.end + 1 ? " " : "") + i.str).join("").trim() };
  };
  const pair = (k: number) => {
    const word = drawn[k], top = word?.size && !word.math && !word.mono ? level(k) : undefined;
    const under = top && drawn[top.end];
    if (!word || !under || under.math || under.size !== word.size || Math.abs(under.x - word.x) > 1 || word.y - under.y < word.size * 0.9 || word.y - under.y > word.size * 1.5) return;
    const gloss = level(top.end);
    // A column of prose, or of a table's sentences, has more words to a line.
    return [top, gloss].every(({ text }) => /\p{L}/u.test(text) && text.split(" ").length <= 3) ? { top, gloss } : undefined;
  };
  const wide = (t: string) => t.replace(/\p{M}/gu, "").length;
  for (let k = 0; k < drawn.length; ) {
    const pairs = [];
    let end = k;
    for (let p = pair(k); p && (!pairs.length || (Math.abs(p.top.y - pairs[0]!.top.y) < 1 && p.top.x > pairs.at(-1)!.top.x)); p = pair(end)) pairs.push(p), (end = p.gloss.end);
    // Authors side by side, each over where they work, are no sentence.
    if (pairs.length < 2 || pairs.every((p) => /^\p{Lu}\S*(?: \p{Lu}\S*)+$/u.test(p.top.text))) {
      k++;
      continue;
    }
    // Its "a." stands before it on the line.
    let from = k;
    while (drawn[from - 1] && !taken.has(drawn[from - 1]!) && drawn[from - 1]!.str.length < 8 && drawn[from - 1]!.x < drawn[from]!.x && Math.abs(drawn[from - 1]!.y - drawn[k]!.y) < 1) from--;
    let words = drawn.slice(from, k).map((i) => i.str).join(" ");
    let under = "";
    for (const { top, gloss } of pairs) {
      const at = Math.max(wide(words), wide(under)) + (words ? 2 : 0);
      words += " ".repeat(at - wide(words)) + top.text;
      under += " ".repeat(at - wide(under)) + gloss.text;
    }
    for (const i of drawn.slice(from, end)) taken.set(i, undefined);
    taken.set(drawn[from]!, { ...drawn[from]!, str: BLOCK + (blocks.push("```\n" + words + "\n" + under + "\n```") - 1) + BLOCK_, letters: 0, size: 0, eol: true, font: "" });
    k = end;
  }
  return items.flatMap((i, n) => (taken.has(i) ? taken.get(i) ?? [] : taken.get(items[n + 1]!) ? { ...i, eol: true } : i));
}

/** Inline LaTeX that KaTeX draws. */
function draws(tex: string): boolean {
  try {
    for (const m of tex.matchAll(/\$([^$]+)\$/g)) katex.renderToString(m[1]!, { throwOnError: true, strict: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** The table in a block of text, when its lines are a table's rows: two or more columns of short cells
 *  set more than a letter's height apart, the same number on every line, each column starting or ending
 *  at one place, and six cells or more. Prose has no such gaps, a list has one column, and a cell that
 *  wraps onto a second line is left as text, as before. Each cell is placed, so it reads the PDF's words. */
export function gridOf(items: Pick<Item, "str" | "x" | "end" | "y" | "size">[]): { rows: number; cols: number; cells: Cell[] } | undefined {
  const rows: { y: number; cells: { l: number; r: number; text: string; size: number }[] }[] = [];
  for (const i of items) {
    if (!i.str.trim() || !i.size) continue;
    let row = rows.find((w) => Math.abs(w.y - i.y) < i.size / 2);
    if (!row) rows.push((row = { y: i.y, cells: [] }));
    const c = row.cells.findLast((k) => k.l <= i.x);
    if (c && i.x - c.r <= i.size) Object.assign(c, { r: Math.max(c.r, i.end), text: c.text + i.str });
    else row.cells.push({ l: i.x, r: i.end, text: i.str, size: i.size });
  }
  rows.sort((a, b) => b.y - a.y);
  for (const w of rows) w.cells.sort((a, b) => a.l - b.l);
  const cols = rows[0]?.cells.length ?? 0;
  if (rows.length < 2 || cols < 2 || rows.length * cols < 6) return;
  const first = rows[0]!.cells;
  if (!rows.every((w) => w.cells.length === cols && w.cells.every((c) => c.text.trim().length <= 32))) return;
  if (!first.every((c, k) => rows.every((w) => Math.abs(w.cells[k]!.l - c.l) < 4) || rows.every((w) => Math.abs(w.cells[k]!.r - c.r) < 4))) return;
  if (!rows.some((w) => w.cells.some((c) => /\p{L}{2}/u.test(c.text)))) return;
  // Two columns are a table only when one of them is figures under its heading: a formula's "where" lines
  // (a symbol, then what it means) and a glossary line up the same way and are prose.
  const figures = (k: number) => rows.slice(1).every((w) => /^[\s\d.,%±+\-−–()<>=~×*$€£]+$/u.test(w.cells[k]!.text) && /\d/.test(w.cells[k]!.text));
  if (cols === 2 && !figures(0) && !figures(1)) return;
  // A list whose numbers or bullets stand apart from its lines is a list.
  if (rows.every((w) => /^\s*(?:\(?[\p{L}\p{N}]{1,3}[.)]|[^\p{L}\p{N}\s])\s*$/u.test(w.cells[0]!.text))) return;
  return { rows: rows.length, cols, cells: rows.flatMap((w, row) => w.cells.map((c, col) => ({ row, col, rows: 1, cols: 1, header: row === 0, text: c.text.trim(), box: { l: c.l, r: c.r, b: w.y, t: w.y + c.size } }))) };
}

/** The letters and digits of a text, for matching a reader's cell to pdf.js's items whatever their
 *  spacing, dots or dashes. */
const bare = (t: string) => t.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

function table(r: Extract<Region, { kind: "table" }>, items: Item[]): string {
  const grid = Array.from({ length: r.rows }, () => Array.from({ length: r.cols }, () => ""));
  // A cell with no box (the reader places only the whole table) takes the first unused run of
  // pdf.js items that spells the same letters and digits, in reading order, so its powers and bold
  // stay; with none, the reader's own text.
  const used = new Set<Item>();
  const spelled = (text: string): Item[] => {
    const want = bare(text);
    if (!want) return [];
    for (let s = 0; s < items.length; s++) {
      if (!bare(items[s]!.str)) continue; // a dash or a space starts no cell's run
      let got = "";
      for (let e = s; e < items.length && !used.has(items[e]!); e++) {
        got += bare(items[e]!.str);
        if (got === want) {
          const run = items.slice(s, e + 1);
          for (const i of run) used.add(i);
          return run;
        }
        if (!want.startsWith(got)) break;
      }
    }
    return [];
  };
  for (const c of r.cells) {
    if (c.row >= r.rows || c.col >= r.cols) continue;
    // A cell's text may wrap: a step down to the next line ends one, a raised power doesn't.
    const its = c.box ? items.filter((i) => inside(i, c.box!)) : spelled(c.text);
    const own = pageLines(its.map((i, n) => ({ ...i, eol: i.eol || (!!its[n + 1] && its[n + 1]!.y < i.y - (i.size || 8) * 0.6) })))
      .map((l) => l.text)
      .join(" ");
    const text = emphasis(own.replace(/\uE010[^\uE011]*\uE011/g, "")).trim() || c.text;
    grid[c.row]![c.col] = text.replace(/\|/g, "\\|").replace(/\s+/g, " ");
  }
  // The header is the run of rows from the top whose every cell is a header; the reader may also mark a
  // label row lower down (a table's "FLOPs" line), which stays in the body.
  let head = 0;
  while (head + 1 < r.rows && r.cells.some((c) => c.row === head + 1) && r.cells.every((c) => c.row !== head + 1 || c.header)) head++;
  // Markdown has one header row: a header set over two rows reads as one, its parts joined.
  const top = grid.slice(0, head + 1).reduce((a, row) => a.map((t, i) => [t, row[i]].filter(Boolean).join(" ")), grid[0]!.map(() => ""));
  // A header row is bold already: its own bold marks would only repeat that.
  const rows = [top.map((t) => t.replace(/^\*\*(.*)\*\*$/, "$1")), ...grid.slice(head + 1)].filter((row) => row.some(Boolean));
  if (rows.length < 2) return "";
  const line = (row: string[]) => `| ${row.join(" | ")} |`;
  return [line(rows[0]!), line(rows[0]!.map(() => "---")), ...rows.slice(1).map(line)].join("\n");
}

type Doc = Awaited<ReturnType<typeof openPdf>["promise"]>;

/** A filled form's answers on a page, each as "Field: value": the values live in the form's fields, not the
 *  page's text, so a filled form came in blank (deep import pass, pdfs-04). A box ticked is ✓; one left empty, none. */
async function formValues(page: Awaited<ReturnType<Doc["getPage"]>>): Promise<string[]> {
  type Widget = { subtype?: string; fieldName?: string; alternativeText?: string; fieldValue?: unknown; checkBox?: boolean; radioButton?: boolean; buttonValue?: string; exportValue?: string };
  const out: string[] = [];
  for (const a of (await page.getAnnotations()) as Widget[]) {
    if (a.subtype !== "Widget") continue;
    const name = (a.alternativeText || a.fieldName || "").replace(/\s+/g, " ").trim();
    const raw = [a.fieldValue ?? ""].flat().map(String).join(", ").trim();
    // A ticked box is ✓; a choice of several is the one picked, once for its group (code review).
    const value = a.checkBox ? (raw && raw !== "Off" ? "✓" : "") : a.radioButton ? (raw && raw !== "Off" && raw === a.buttonValue ? raw : "") : raw;
    if (name && value) out.push(`${name}: ${value}`);
  }
  return out;
}

/** The PDF's own outline (its bookmarks): each top-level entry's title and the page it opens on
 *  (0-based). The author's chapters, where the outline has them (D115). */
type Entry = { title: string; page: number };
async function outlineOf(doc: Doc): Promise<{ chapters: Entry[]; sections: (Entry & { depth: number })[] }> {
  const top = (await doc.getOutline()) ?? [];
  type Node = (typeof top)[number];
  const place = async (e: Node): Promise<Entry | null> => {
    const dest = typeof e.dest === "string" ? await doc.getDestination(e.dest) : e.dest;
    const ref = Array.isArray(dest) ? dest[0] : null;
    if (!ref || !e.title?.trim()) return null;
    return { title: e.title.replace(/\s+/g, " ").trim(), page: typeof ref === "number" ? ref : await doc.getPageIndex(ref) };
  };
  const chapters: Entry[] = [];
  // Its lists of tables and figures, set beside the chapters, start over at the first page: they are no chapters.
  for (const e of top.filter((e) => !/^\s*(?:table|fig(?:ure|\.)?)\s+[\w.-]*\d/i.test(e.title ?? ""))) {
    const at = await place(e);
    if (!at) return { chapters: [], sections: [] }; // one it can't place: trust none of them
    chapters.push(at);
  }
  // The sections inside each chapter, as subheadings (deep import pass, pdfs-07): one that can't be placed is left out alone.
  const sections: (Entry & { depth: number })[] = [];
  const walk = async (list: Node[], depth: number) => {
    for (const e of list) {
      const at = depth > 1 ? await place(e).catch(() => null) : null;
      if (at) sections.push({ ...at, depth });
      if (depth < 3 && e.items?.length) await walk(e.items, depth + 1);
    }
  };
  await walk(top, 1);
  return { chapters, sections };
}

/** Each outline entry becomes a chapter: a `<!-- chapter N -->` marker and a `## title` where its
 *  page has the title's line (or at the page's top), so chapter recall and the outline rail see the
 *  chapters the author made. An outline of one entry, or out of page order, is not a table of chapters.
 *  A paper prints "1 Introduction" where its outline says "Introduction": the line is found with or without
 *  its section number, and the heading keeps the page's number. A line of the title's own length is looked for
 *  first, so a paragraph that only opens with the same word never takes the heading from the line below it.
 *  Each entry goes below the one before it on its page: one with no line of its own went in at the page's top,
 *  last first, above the page's own headings (F733). */
function markChapters(paras: Para[][], outline: { title: string; page: number; depth?: number }[], sections = false): boolean {
  if (sections) outline = outline.filter((e) => e.page < paras.length);
  else if (outline.length < 2 || outline.some((e, i) => e.page >= paras.length || (i > 0 && e.page < outline[i - 1]!.page))) return false;
  const words = (t: string) => plain(t).replace(/^#+\s*/, "").replace(/[*_]/g, "").replace(/\s+/g, " ").trim();
  const fold = (t: string) => words(t).toLowerCase();
  const NUMBER = /^\d+(\.\d+)*\.?\s+(?=\S)/;
  // "Chapter 2: Infants and Toddlers" stands on its page as a great "2" and the name.
  const unnumbered = (t: string) => t.replace(NUMBER, "").replace(/^\p{L}+ \d+: (?=\S)/u, "");
  // Entries that no page prints, over pages with headings of their own, are the names of the files joined into this one
  // ("2019-06-30 Supporting Information").
  const printed = (e: { title: string }, page?: Para[]) => bare((page ?? []).map((p) => plain(p.text)).join(" ")).includes(bare(unnumbered(e.title)).slice(0, 40));
  if (!sections && outline.every((e) => paras[e.page]!.some((p) => p.text.startsWith("#")) && !printed(e, paras[e.page]) && !printed(e, paras[e.page + 1]))) return false;
  /** Where the last chapter head went on each page: the next one on that page goes below it. */
  const last = new Map<number, number>();
  outline.forEach((e, n) => {
    const full = fold(e.title);
    const text = (p: Para) => (!p.note && !isBlock(p.text) ? fold(p.text) : null);
    const find = (n: number, fits: (got: string) => boolean) => {
      const at = (paras[n] ?? []).flatMap((p, i) => (i > (last.get(n) ?? -1) && text(p) !== null && fits(text(p)!) ? [i] : []));
      return at.find((i) => paras[n]![i]!.text.startsWith("#")) ?? at[0] ?? -1; // the heading, not a picture's label in its words
    };
    const starts = (want: string) => (got: string) => got.startsWith(want) || (got.length >= 3 && want.startsWith(got));
    // The title's own line: as the outline has it, or the same words behind (or without) a section number.
    const short = (got: string) => unnumbered(got).length <= unnumbered(full).length + 3;
    const own = (n: number) => find(n, (got) => short(got) && (starts(full.slice(0, 40))(got) || starts(unnumbered(full).slice(0, 40))(unnumbered(got))));
    let on = e.page, at = own(on);
    // An outline may name the page before (a journal's "References" pointed at its Conclusions).
    if (at < 0 && own(on + 1) >= 0) at = own(++on);
    const page = paras[on]!;
    // A bookmark with broken words ("5.4 lan]EskaleutEskaleut") is the heading with its number.
    const section = sections && at < 0 ? full.match(/^\d+(?:\.\d+)+ /)?.[0] : undefined;
    // A paragraph that only opens with the number is no heading.
    if (section) at = find(on, (got) => got.startsWith(section) && got.length <= 100 && !/[.!?] \S/.test(got.slice(section.length)));
    const line = at >= 0 ? page[at]!.text : null;
    // A section is marked only on its own line: the page shows it, the outline only names it.
    if (sections && line === null) return;
    // No such line: a paragraph that opens with the title, which the heading goes above.
    if (at < 0) at = find(on, starts(full.slice(0, 40)));
    // The page's section number, when the outline left it off.
    const number = line !== null && !NUMBER.test(full) ? (NUMBER.exec(words(line))?.[0].trim() ?? "") : "";
    const title = section ? words(line!) : `${number ? `${number} ` : ""}${e.title}`;
    const head = { text: sections ? `${"#".repeat(Math.min(6, 2 + (e.depth ?? 1) - 1))} ${title}` : `<!-- chapter ${n + 1} -->\n\n## ${title}`, note: false };
    if (line !== null) page[at] = head;
    else page.splice((at = at >= 0 ? at : (last.get(on) ?? -1) + 1), 0, head);
    last.set(on, at);
  });
  return true;
}

/** Each page's box in points ([left, bottom, right, top]), for placing what the page reader saw in
 *  its picture of the page. */
export async function pageViews(data: Uint8Array): Promise<number[][]> {
  const task = openPdf(data);
  const doc = await task.promise;
  const out: number[][] = [];
  for (let n = 1; n <= doc.numPages; n++) out.push([...upright(await doc.getPage(n)).view]);
  await task.destroy();
  return out;
}

/** Each page's words as pdf.js reads them: two files with the same are the same pages, whatever else differs. */
export async function pageTexts(data: Uint8Array): Promise<string[]> {
  const task = openPdf(data);
  const doc = await task.promise;
  const out: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) out.push((await (await doc.getPage(n)).getTextContent()).items.map((i) => ("str" in i ? i.str : "")).join(" "));
  await task.destroy();
  return out;
}

export async function pdfToDoc(data: Uint8Array, regions: Region[] = [], figureBudget = MAX_FIGURES_BYTES): Promise<PdfDoc> {
  const task = openPdf(data);
  const doc = await task.promise;
  const meta = await pdfMeta(doc);
  const outline = await outlineOf(doc).catch(() => ({ chapters: [], sections: [] }));
  const items: Item[][] = [];
  /** How many pages are wider than tall. */
  let wide = 0;
  const figures: (Asset & { box: Box })[][] = [];
  const pageImages: boolean[] = [];
  const fields: string[][] = [];
  const seen = new Map<string, number>();
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const tc = await page.getTextContent();
    // A figure that won't decode never costs the text. Reading the figures loads the page's fonts,
    // whose names say which text is bold or italic.
    const shown = upright(page);
    if (shown.view[2]! - shown.view[0]! > shown.view[3]! - shown.view[1]!) wide++;
    const read = await pageFigures(page, shown).catch(() => ({ figures: [], pageImage: false, unseen: new Set<string>(), unnamed: new Map<string, string>(), over: [] }));
    const figs = read.figures.map((f) => ({ data: png(f.width, f.height, f.rgba), box: f.box })).map((f) => ({ name: assetName(f.data, "png"), ...f }));
    pageImages.push(read.pageImage);
    const font = (id: string) => {
      try {
        return String((page.commonObjs.has(id) && (page.commonObjs.get(id) as { name?: string })?.name) || "");
      } catch {
        return "";
      }
    };
    items.push(tc.items.filter((i): i is TextItem => "str" in i && !unseenText(read.unseen, i.fontName, i.transform[5])).map((i) => {
      const [, , , size, x, y] = i.transform as number[];
      const over = /^\s/.test(i.str) && read.over.some((o) => Math.abs(o[1]! - y!) < 0.1 && o[0]! - x! > -0.1 && o[0]! - x! < size! * 0.1);
      return toItem({ ...i, str: (over ? i.str.trimStart() : i.str).replaceAll("\ufffd", read.unnamed.get(i.fontName) ?? "\ufffd") }, font, shown.place);
    }));
    fields.push(await formValues(page).catch(() => []));
    for (const name of new Set(figs.map((f) => f.name))) seen.set(name, (seen.get(name) ?? 0) + 1);
    figures.push(figs);
  }
  await task.destroy();
  // On three or more pages it is a logo or a header band, not a figure.
  const kept = figures.map((f) => f.filter((a) => (seen.get(a.name) ?? 0) < 3));
  const assets = withinFigureBudget(kept.flat(), figureBudget);
  const unread = dropUnnamed(items);
  dropLineNumbers(items);
  const body = bodySize(items);
  // Slides: wide pages of few words. A book scanned two pages at a time has many.
  const deck = wide > items.length / 2 && items.flat().reduce((n, i) => n + i.str.length, 0) < items.length * 1200;
  plainFaces(items);
  const structure = structureOf(items);
  const blocks: string[] = [];
  const split = items.map((p) => (deck ? { items: p, notes: [] } : splitMargins(p, body))); // a slide has no margin to write in
  // A scanned PDF: most of its pages have no text of their own.
  const worded = (i: Item) => /[\p{L}\p{N}]{2}/u.test(i.str);
  const scanned = items.filter((p) => p.filter(worded).length < 5).length * 2 > items.length;
  const needsRecognition: number[] = [];
  const raw = split.map((p, i) => {
    // A scan can have a page number or a small stamp in its text layer.
    // A page the size of its picture with no words of its own: a page number or a stamp may be there, letters of a
    // caption may not (a full-page figure and its caption keep the picture's words in the picture). A file that is
    // mostly such pages (a scan stored some other way) counts every page with no text of its own.
    const own = items[i]!.map((item) => item.str).join("");
    const scan = (pageImages[i] === true || scanned) && bare(own).length < 20 && bare(own).replace(/\p{N}/gu, "").length < 3;
    const before = blocks.length;
    const page = i + 1;
    const read = swapRegions(p.items, regions.filter((r) => r.page === page), blocks, scan);
    const lines = unplotted(pageLines(deck || unread[i] ? read : glosses(read, blocks), deck));
    if (unread[i] || (scan && blocks.length === before)) needsRecognition.push(page);
    return lines;
  });
  const faces = new Map<string, number>();
  for (const i of items.flat()) faces.set(i.font, (faces.get(i.font) ?? 0) + i.str.length);
  const letters = [...faces.values()].reduce((a, n) => a + n, 0);
  for (const l of raw.flat()) if ((faces.get(l.font ?? "") ?? 0) > letters * 0.1) l.font = undefined;
  const step = lineGap(raw);
  const own = lineGap(raw, body);
  // A report set far apart, half of it tables and notes set close: its own step, or each of its lines stands alone.
  const typical = own < Infinity && own > step * 1.4 ? own : Math.min(step, own);
  const lines = dropRunning(raw, body, step, deck).map((page, i) => topDown(deck ? slideLines(page, body, unread[i]) : page, body, typical));
  const words = wordsOf(lines);
  // A name in bold that comes back over the text, of words the text never writes small, is who speaks in an interview, no heading.
  const speakers = new Map<string, Line[]>();
  for (const l of lines.flat()) if (LABELLED.test(l.text) && NAME.test(plain(l.text)) && Math.abs(l.size - body) <= body * 0.1) speakers.set(plain(l.text), [...(speakers.get(plain(l.text)) ?? []), l]);
  const small = new Set(lines.flat().flatMap((l) => plain(l.text).match(/(?<!\p{L})\p{Ll}+/gu) ?? []));
  for (const [name, said] of speakers) if (said.length >= 3 && !name.match(/\p{Lu}\p{L}+/gu)?.some((w) => small.has(w.toLowerCase()))) for (const l of said) l.head ??= 0;
  // A heading's size is the level above the rest where one stands right over a smaller heading and none right under a larger.
  const over = new Set<number>(), under = new Set<number>();
  for (const page of lines) page.forEach((l, i) => {
    const next = page[headAt(page, i, body)?.end ?? -1];
    if (!l.head && next && next.size > body * 1.1) (over.add(l.size), under.add(next.size));
  });
  for (const size of under) over.delete(size);
  // JSTOR's own sheet before an old article says nothing of it.
  const jstor = lines.length > 1 && (lines[0] ?? []).some((l) => /^Early Journal Content on JSTOR/.test(plain(l.text)));
  if (jstor) (lines[0] = []), (kept[0] = []);
  const paras = lines.map((l, i) => {
    const page = paragraphs(l, body, typical, words, blocks, over);
    // A margin glossary's definitions after the page's text, above its footnotes. A foot may be read first, before the title: its place is no end of the text.
    page.splice(page.findLastIndex((p) => !p.note) + 1, 0, ...split[i]!.notes.map((text) => ({ text, note: false, aside: true })));
    drawnLabels(page);
    return page;
  });
  // Where the authors work, numbered over page 1's text, is no footnote.
  for (const p of paras[0] ?? []) if (p.note && paras[0]!.some((o) => !o.note && !o.aside && o.text.length > 200 && o.box && p.box && o.box.t < p.box.b && o.box.l < p.box.r && p.box.l < o.box.r)) p.note = false;
  // A paragraph that runs on in the next column or page, or below a picture, ends where it starts: past the notes,
  // captions and pull quotes between, which the file may draw anywhere.
  let open: { page: number; at: number } | undefined;
  /** The text goes on: after words no sentence ends on, in lower case or a bracket, or after a hyphen that stands in such words elsewhere ("non-" "Euclidean"), not a table's "Variables" after "fac-". */
  const goesOn = (from: string, p: Para) => {
    const broken = from.match(/[\p{L}\d]+-$/u)?.[0].toLowerCase();
    return (UNFINISHED.test(from) && /\p{L}/u.test(p.text)) || /^(?:\(?\p{Ll}{2}|\((?!Continued)\p{Lu}\p{Ll}|a\s)/u.test(plain(p.text)) || (!!broken && (/^\p{Ll}/u.test(plain(p.text)) || (/^[\p{L}\d]/u.test(p.text) && [...words].some((w) => w.startsWith(broken)))));
  };
  /** A table's cells, up to the caption that may follow in the same lines: numbers and names, no sentence's commas, few plain words. */
  const cells = (t: string) => {
    const [row = ""] = t.split(/ (?=T(?:able|ABLE) \d+[.:])/);
    const all = row.split(/\s+/);
    const plainly = all.filter((w) => /^\(?\p{Ll}{2}/u.test(w)).length;
    return all.length >= 5 && !/^(?:#|- )|[=∈∑∫≤≥]| [+−<>→∇∼≈·] |\p{L}[.,;:]? ?[.,;:](?: |$)/u.test(row) && plainly < (/\d/.test(row) ? all.length * 0.45 : 1);
  };
  paras.forEach((page, n) => {
    let past = false;
    for (let k = 0; k < page.length; k++) {
      const p = page[k]!;
      if (p.note || p.aside || CAPTION.test(plain(p.text)) || cells(plain(p.text))) {
        past = true;
        continue;
      }
      const from = open && open.page >= n - 1 && (p.jump || past) ? paras[open.page]![open.at]! : undefined;
      if (from && !/^(?:#|- )/.test(from.text) && !/^(?:#|- )/.test(p.text) && !isBlock(from.text) && !isBlock(p.text) && goesOn(plain(from.text), p) && !/[.!?:;”"’)\]]$/.test(plain(from.text)) && plain(from.text).length > 30) {
        from.text = join(from.text, p.text, words);
        page.splice(k--, 1);
      } else if (p.jump && !/\p{Ll}[.,;:] /u.test(plain(p.text)) && CAPTION.test(plain(page[k + 1]?.text ?? ""))) {
        past = true; // a table's cells or a figure's words at the top of the page, over their caption
        continue;
      } else open = { page: n, at: k };
      past = false;
    }
  });
  // Sections only under chapters it could mark: an outline out of page order is no table of chapters (code review).
  if (markChapters(paras, outline.chapters)) markChapters(paras, outline.sections, true);
  // Once the headings are marked and the sentences whole, so neither goes into the figure under it.
  const scans = pageImages.filter(Boolean).length > pageImages.length / 2;
  paras.forEach((page, i) => (paras[i] = drawnLabels(page, kept[i]!.map((f) => f.box), scans)));
  const shown = new Set(assets.map((a) => a.name));
  const notes = footnotes(paras);
  const image = (a: Asset & { box: Box }) => ({ text: `${BLOCK}${blocks.push(shown.has(a.name) ? `![](assets/${a.name})` : PAST_FIGURES) - 1}${BLOCK_}`, note: false, box: a.box });
  const pages = paras.map((p, i) => [...withFigures(p, kept[i]!.map(image)).map((x) => (isBlock(x.text) ? blocks[Number(x.text.slice(1, -1))]! : notes(x.text, i))), ...fields[i]!].join("\n\n"));
  const text = pages.join("\n\n");
  // Letters and numbers only: a font pdf.js can't map leaves its punctuation, which is no text to read.
  // The form's answers aren't the page's own text: a scanned form is still a scan (code review).
  if (fields.flat().reduce((t, f) => t.replace(f, ""), text.replaceAll(PAST_FIGURES, "")).replace(/!\[\]\(assets\/[^)]+\)/g, "").replace(/[^\p{L}\p{N}]/gu, "").length < 20) {
    throw new ScannedPdf();
  }
  if (needsRecognition.length) {
    // Where its words can't be read (the iPhone, which has no recognizer here; a recognizer that fails), the page
    // says so, never left empty unsaid (D96).
    const recognized = await recognizedPages(data, "pdf", needsRecognition).catch(() => null);
    needsRecognition.forEach((page, i) => {
      // A page it read and found no words on says so too, never left empty unsaid.
      const words = (recognized && codeBack(recognized[i]!.trim(), unread[page - 1] ? (pages[page - 1]!.match(/^```[\s\S]*?^```$/gm) ?? []) : [])) || PAGE_UNREAD;
      // Beside letters with no names stand its pictures and, unread, its code, headings and whole sentences: what is left of a formula
      // or a table without them says something else ("∑ (observed[i] predicted[i])", its minus and square gone).
      const whole = (b: string) => b.startsWith("![](") || (words === PAGE_UNREAD && (b.startsWith("```") ? /\p{L}{3}/u.test(b.slice(3)) : (/^(?:#{1,6} )?[*_]*\p{Lu}[\p{L}\d\s,'’%-]*(?:(?<=\p{L}{3}) \(\p{L}{4,}\))?[.:!?]?[*_]*$/u.test(b) && /\p{Ll}|\p{L}{4}/u.test(b)) || (b.match(/\p{L}{2,}/gu)?.length ?? 0) >= 4));
      const own = unread[page - 1] ? pages[page - 1]!.match(/^```[\s\S]*?^```$|^.+(?:\n.+)*/gm)?.filter(whole).join("\n\n") : pages[page - 1];
      pages[page - 1] = [words, own].filter(Boolean).join("\n\n");
    });
  }
  // A metadata title that is only a file or tool name ("1706", "Microsoft Word - draft.docx") loses to page 1's.
  const said1 = (page: Line[] | undefined) => (page ?? []).map((l) => l.text);
  const said = (page: Line[] | undefined) => (page ?? []).map((l) => plain(l.text)).join(" ");
  // A conference puts a cover sheet of its own before the paper (USENIX), whose page is then the second; so do JSTOR,
  // and a book whose "Chapter 5" opens on a page naming its papers.
  const half = /^(?:chapter|part|unit)\b.{0,5}$/i.test(titleFrom(lines[0] ?? [], body) ?? "") ? titleFrom(lines[1] ?? [], body) : undefined;
  const cover = lines.length > 1 && (jstor || /\bpaper is included in the Proceedings of\b/i.test(said(lines[0])) || (!!half && bare(said(lines[0])).includes(bare(half))));
  const first = lines[cover ? 1 : 0] ?? [];
  // A title field that holds the whole reference: "Principles of Instruction, by Barak Rosenshine; American Educator Vol. 36".
  const sheet = nber(said1(lines[0])), file = FILE_NAMED.test(meta.title ?? "") || strayTitle(meta.title, titleFrom(first, body), said(first)) ? undefined : cleanTitle(meta.title);
  const { title: named, author: by } = reference(file) ?? {};
  const court = opinion(file);
  const given = court?.title ?? (sheet ? cased(sheet.title, lines) : named ?? (jstor ? articleTitle(first) : file));
  // A title that is the running head too was taken off page 1 with it ("Learning Transferable Visual Models…", over "Abstract").
  const opening = cover ? 1 : 0, large = titleFrom(first, body), own1 = large && FILE_NAMED.test(large) ? titleFrom(raw[opening] ?? [], body) : large;
  const printed = headTitle(own1, raw, said(first.filter((l) => l.size >= body * 1.15)));
  // The same letters as page 1 prints them: "24.09x Guide to Logic", where the file says "2409x guide to logic".
  const whole = tidied(given && printed && bare(given) === bare(printed) && /\p{Ll}/u.test(printed) ? printed : given ?? printed);
  const mixed = given ? undefined : unmixed(whole, said1(raw[opening])), title = mixed?.title ?? whole;
  // Many a file names only its first author, or none, or spells one it couldn't ("Nicol\uFFFD").
  const field = /\uFFFD/.test(meta.author ?? "") ? undefined : meta.author;
  const found = sheet?.authors ?? byline(first, title ?? ""), heads = own1 === large ? first : raw[opening] ?? [], below = authorsUnder(said1(heads), title ?? "", (i) => (heads[i]?.size ?? 0) > body * 1.15),
    names = found.length && !(below.length > found.length && found.every((n) => below.includes(n))) ? found : below;
  // Set larger than the text, they are its byline and no heading (Frontiers).
  pages[opening] = (pages[opening] ?? "").replace(/^#+ (.+)$/gm, (head, t: string) => (names.length && names.every((n) => t.includes(n)) && bare(t).length < bare(names.join("")).length + 20 ? t : head));
  const markdown = (court ? opinionParts(pages) : pages).map((p, i) => `<!-- page ${i + 1} -->\n\n${p}`).join("\n\n") + "\n";
  const author = !field || (names.length > 1 && names[0] === field) ? mixed?.author || names.join(", ") || by || owner(said(first)) || bookOwner(raw.slice(0, 5).map(said1)) || meta.author : field;
  const published = /\b(?:Published|PUBLISHED)(?: [Oo]nline)?:? (\p{Lu}\p{L}+ \d{1,2}, \d{4}|\d{1,2} \p{Lu}\p{L}+ \d{4}|\d{4}-\d\d-\d\d)\b/u.exec(plain(pages[0] ?? "").replace(/[*_]+|\s+/g, " ").replace(/ +/g, " "))?.[1];
  return { title, author, published: cleanDate(published) ?? court?.date ?? sheet?.date ?? printedDate((raw[opening] ?? []).map((l) => l.text)), body: markdown, assets, structure };
}
