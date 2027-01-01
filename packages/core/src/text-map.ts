// Shared Markdown-to-shown-text map for core anchoring and the Mac/iPhone reader.
// This module has no DOM or platform dependencies.
// Both sides are reduced to a "skeleton": the characters that render as text, minus whitespace
// and, outside code, the punctuation Markdown uses for emphasis, code, links and tables (in code each
// one is a character he reads, `items[0]`). A formula is one character of its own (MATH), drawn by
// KaTeX from its TeX: a selection touching it takes all of it, quoted as its `$$…$$`. A selection is matched
// in the source skeleton to recover the exact source text (so `ore highlight` gets an exact
// match), and a stored annotation's `exact` is matched in the rendered skeleton to paint it.

import { decodeNamedCharacterReference } from "decode-named-character-reference";
import { proseLines } from "./note-parts";

// Every space JS counts as one, thin and em spaces too: arXiv writes "i.e.\u2009internal", and a quote of it has a plain space.
const BLANK = new Set([..." \t\n\r\f\v\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"]);
const IGNORED = new Set([...BLANK, ..."*_`[]|~"]);
/** A formula's place in both skeletons: one character, never one of the text's. */
export const MATH = "\uFFFC";
export const skipped = (c: string, code: boolean) => (code ? BLANK : IGNORED).has(c);

/** `refs`: where a character reference (`&amp;`) starts in the source, and how long it is there. */
export type Skeleton = { chars: string; map: number[]; refs: Map<number, number> };

// A link's destination and optional title (CommonMark): balanced or escaped parens, `<…>`, or a quoted
// title, as Wikipedia writes them (`…/Memory_\(psychology\) "Memory (psychology)"`).
const DEST = String.raw`(?:<[^<>\n]*>|(?:[^\s()\\]|\\.|\((?:[^\s()\\]|\\.)*\))*)`;
const TITLE = String.raw`(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^()\\]|\\.)*\))`;
const TAIL = String.raw`\(\s*${DEST}(?:\s+${TITLE})?\s*\)`;
const LABEL = String.raw`(?:[^\[\]\\\n]|\\.)*`;
const label = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const IMAGE = new RegExp(String.raw`!\[(?:\\.|[^\]\\\n])*\]${TAIL}`, "g");
const LINK_TAIL = new RegExp(String.raw`\]${TAIL}`, "g");
const DEFINITION = new RegExp(String.raw`^ {0,3}\[(${LABEL})\]:[ \t]*(?:<[^<>\n]*>|\S+)(?:[ \t]+${TITLE})?[ \t]*$`, "gm");
/** `c` as a mark, not a character written with a "\\" before it: an even run of them escapes each other. */
const mark = (c: string) => String.raw`${c}(?<=(?<!\\)(?:\\\\)*${c})`;
const FULL_REF = new RegExp(String.raw`${mark("\\[")}(${LABEL})\]\[(${LABEL})\]`, "g");
const REFERENCE = new RegExp(String.raw`${mark("&")}(?:#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});`, "g");
/** A footnote's mark, also one the passage's end cuts through. */
const FOOTNOTE_REF = new RegExp(String.raw`${mark("\\[")}\^[^\]\s]+(?:\]|$)`, "g");
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;

/** A line's indent in columns (a tab to the next multiple of 4) and where its text starts. */
function indentOf(line: string): { cols: number; lead: number } {
  let cols = 0;
  let lead = 0;
  for (; line[lead] === " " || line[lead] === "\t"; lead++) cols = line[lead] === "\t" ? cols + 4 - (cols % 4) : cols + 1;
  return { cols, lead };
}
const LIST_ITEM = /^( {0,3}(?:[-+*]|\d{1,9}[.)]))([ \t]+|$)/;

const quoteDepth = (prefix: string) => prefix.match(/>/g)?.length ?? 0;

/** Which characters are code (a fenced block's lines, an indented block's, a code span's text), where Markdown
 *  syntax does not apply: the reader shows each one as written. 1 marks code, 2 a fence line (never shown).
 *  An indented block is CommonMark's: 4 columns in, not a paragraph's lazy line, and in a list 4 past the item's text. */
export function codeOf(md: string): Uint8Array {
  const code = new Uint8Array(md.length);
  let open: { ch: string; len: number; quotes: number } | null = null;
  let at = 0;
  /** The line before was a paragraph's (an indented line then continues it), and the open list's text column. */
  let para = false;
  let list = -1;
  for (const line of md.split("\n")) {
    const end = at + line.length;
    const { cols, lead } = indentOf(line);
    const blank = lead === line.length;
    // A quoted fence can end with its blockquote. Reconsider the first line outside
    // the quote as ordinary Markdown, including a new fence in a shallower container.
    if (open?.quotes && quoteDepth(line.match(/^[ \t>]*/)![0]) < open.quotes) open = null;
    if (!open && !blank) {
      if (list >= 0 && cols < list && !LIST_ITEM.test(line) && !para) list = -1; // a line left of the item's text ends the list
      if (!para && cols >= (list >= 0 ? list : 0) + 4) {
        code.fill(1, at + lead, end);
        at = end + 1;
        continue;
      }
    }
    if (open) {
      const close = line.match(/^[ \t>]*(`{3,}|~{3,})[ \t]*$/);
      if (close && close[1]![0] === open.ch && close[1]!.length >= open.len && quoteDepth(close[0]) === open.quotes) {
        open = null;
        code.fill(2, at + line.indexOf(close[1]!), end);
      } else {
        // Inside a quote each code line starts with the quote's ">", which is not code.
        let lead = 0;
        for (let q = 0; q < open.quotes; q++) {
          let k = lead;
          while (line[k] === " " || line[k] === "\t") k++;
          if (line[k] !== ">") break;
          lead = k + 1 + (line[k + 1] === " " || line[k + 1] === "\t" ? 1 : 0);
        }
        while (line[lead] === " " || line[lead] === "\t") lead++;
        code.fill(1, at + lead, end);
      }
    } else {
      const m = line.match(/^((?:[ \t]*(?:>[ \t]?|[-+*][ \t]+|\d{1,9}[.)][ \t]+))*[ \t]*)(`{3,}|~{3,})(.*)$/);
      if (m && !(m[2]![0] === "`" && m[3]!.includes("`"))) {
        open = { ch: m[2]![0]!, len: m[2]!.length, quotes: quoteDepth(m[1]!) };
        code.fill(2, at + m[1]!.length, end);
      }
    }
    if (!open && !blank) {
      const item = line.match(LIST_ITEM);
      // Its text starts past the marker and 1 to 4 spaces (more, and the text is 1 past the marker: code).
      const w = item && indentOf(item[2]!).cols;
      if (item) list = item[1]!.length + (w! >= 1 && w! <= 4 ? w! : 1);
    }
    // A paragraph goes on until a blank line; a heading, a fence or a rule is a line of its own.
    para = !blank && !open && !code[at + lead] && !/^ {0,3}(#{1,6}([ \t]|$)|(\*[ \t]*){3,}$|(-[ \t]*){3,}$|(_[ \t]*){3,}$)/.test(line);
    at = end + 1;
  }
  // Code spans: a run of backticks up to the next run of the same length in the same paragraph.
  const blank = /\n[ \t]*\n/g;
  for (let i = 0; i < md.length; i++) {
    if (md[i] !== "`" || code[i]) continue;
    let n = 1;
    while (md[i + n] === "`") n++;
    blank.lastIndex = i;
    const stop = md[i - 1] === "\\" ? -1 : (blank.exec(md)?.index ?? md.length);
    let close = -1;
    for (let j = md.indexOf("`", i + n); j >= 0 && j < stop && !code[j]; ) {
      let m = 1;
      while (md[j + m] === "`") m++;
      if (m === n) {
        close = j;
        break;
      }
      j = md.indexOf("`", j + m);
    }
    if (close >= 0) code.fill(1, i + n, close);
    i = (close >= 0 ? close : i) + n - 1;
  }
  return code;
}

/** The text an HTML character reference shows as (`&amp;` is "&"), or null when it is not one. */
function entity(ref: string): string | null {
  const num = ref.match(/^&#(?:(\d{1,7})|[xX]([0-9a-fA-F]{1,6}));$/);
  if (num) {
    const cp = num[1] ? parseInt(num[1], 10) : parseInt(num[2]!, 16);
    return cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff) ? "�" : String.fromCodePoint(cp);
  }
  const named = decodeNamedCharacterReference(ref.slice(1, -1));
  return named === false ? null : named;
}

/** Read character references as the Reader does, leaving unknown ones intact. */
export function decodeCharacterReferences(text: string): string {
  return text.replace(REFERENCE, (ref) => entity(ref) ?? ref);
}

/** What of Markdown source shows on the page: `mask` 1 hides a character, `sub` gives one that shows
 *  as other text (a character reference), `code` marks code. Syntax is looked for outside code only, so a
 *  `# comment`, `List<String>` or `echo $$` in code stays text. Emphasis, code and link brackets are left
 *  to the caller (the skeleton ignores them outside code). `math` is each formula's start and length. */
function shown(md: string, code = codeOf(md)): { code: Uint8Array; mask: Uint8Array; sub: Map<number, { text: string; len: number }>; math: Map<number, number> } {
  // Code is blanked out (same length, lines kept), so the patterns below never match inside it.
  let prose = md;
  if (code.includes(1)) {
    const cs: string[] = [];
    for (let i = 0; i < md.length; i++) cs.push(code[i] === 1 && md[i] !== "\n" ? "\x01" : md[i]!);
    prose = cs.join("");
  }
  const mask = code.map((c) => (c === 2 ? 1 : 0)); // code fences and their info strings
  const hide = (re: RegExp, from = 0) => {
    for (const m of prose.matchAll(re)) mask.fill(1, m.index + from, m.index + m[0].length);
  };
  hide(/<!--[\s\S]*?-->/g);
  // Math, drawn by KaTeX: hidden as text (the caller shows each formula whole, at its start) and blanked
  // like code, so no pattern below reads its TeX as Markdown.
  const math = new Map<number, number>();
  for (const m of prose.matchAll(/\$\$[\s\S]*?\$\$/g)) {
    if (mask[m.index]) continue;
    math.set(m.index, m[0].length);
    mask.fill(1, m.index, m.index + m[0].length);
  }
  if (math.size) {
    const cs = prose.split("");
    for (const [at, len] of math) for (let i = at; i < at + len; i++) if (cs[i] !== "\n") cs[i] = "\x01";
    prose = cs.join("");
  }
  hide(IMAGE); // images
  hide(LINK_TAIL, 1); // link destinations
  // Reference links: a definition never shows, and `[text][label]` shows only its text.
  const defined = new Set<string>();
  for (const m of prose.matchAll(DEFINITION)) {
    if (m[1]!.startsWith("^") || !label(m[1]!)) continue;
    defined.add(label(m[1]!));
    mask.fill(1, m.index, m.index + m[0].length);
  }
  for (const m of prose.matchAll(FULL_REF)) {
    if (defined.has(label(m[2]! || m[1]!))) mask.fill(1, m.index + m[1]!.length + 2, m.index + m[0].length);
  }
  // An autolink shows without its angle brackets.
  for (const m of prose.matchAll(/<(?:[A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*|[^\s<>@]+@[^\s<>@]+)>/g)) mask[m.index] = mask[m.index + m[0].length - 1] = 1;
  hide(/<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^>\n]*)?\/?>/g); // inline HTML tags (never rendered)
  // Block markers: quotes and list markers, then a heading's "#"s; after those the line is the heading's
  // text, so "# 1. The Roots" keeps its "1." (it showed, but a highlight on it could not be found).
  hide(/^[ \t]*(?:(?:>[ \t]?)+|(?:[-+*]|\d{1,9}[.)])[ \t]+)*(?:#{1,6}[ \t]+)?/gm);
  hide(/^[ \t]*(?:[-*_][ \t]*){3,}$/gm); // thematic breaks
  hide(/^[ \t|:-]*-{3,}[ \t|:-]*$/gm); // table separator rows
  for (const m of prose.matchAll(/\\[!-/:-@[-`{-~]/g)) mask[m.index] = 1; // backslash escapes: the "\" goes, the mark stays
  hide(/(?<=^ {0,3}\[\^[^\]\s]+\]):/gm); // a footnote's "[^7]:" shows as its number alone (`footnotes`)
  // A character reference shows as its character ("&amp;" is "&"), kept at its "&".
  const sub = new Map<number, { text: string; len: number }>();
  for (const m of prose.matchAll(REFERENCE)) {
    const text = mask[m.index] ? null : entity(m[0]);
    if (text === null) continue;
    sub.set(m.index, { text, len: m[0].length });
    mask.fill(1, m.index + 1, m.index + m[0].length);
  }
  return { code, mask, sub, math };
}

/** Skeleton of Markdown source; `map[i]` is the source offset of skeleton char i. */
export function sourceSkeleton(md: string): Skeleton {
  const { code, mask, sub, math } = shown(md);
  const parts: string[] = [];
  const map: number[] = [];
  const refs = new Map<number, number>();
  for (const [at, r] of sub) refs.set(at, r.len);
  for (const [at, len] of math) refs.set(at, len);
  for (let i = 0; i < md.length; i++) {
    if (math.has(i)) {
      parts.push(MATH);
      map.push(i);
      continue;
    }
    if (mask[i]) continue;
    const t = sub.get(i)?.text ?? md[i]!;
    for (let k = 0; k < t.length; k++) {
      if (skipped(t[k]!, code[i] === 1)) continue;
      parts.push(t[k]!);
      map.push(i);
    }
  }
  return { chars: parts.join(""), map, refs };
}

/** The index in a skeleton's `map` of the first source character at or after `at`. */
export function sourceIndex(map: number[], at: number): number {
  let lo = 0;
  let hi = map.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (map[mid]! < at) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** A text's words alone: its skeleton without the formulas and pictures, whose places are `objects`. */
export type WordMap = { words: string; map: number[]; end: (at: number) => number; objects: { start: number; end: number }[] };

export function wordMap(md: string): WordMap {
  // A picture stands as one object, as a formula does: written as a formula of the same length, every offset holds.
  const { chars, map, refs } = sourceSkeleton(md.replace(IMAGE, (m) => "$$" + "x".repeat(m.length - 4) + "$$"));
  const end = (at: number) => at + (refs.get(at) ?? 1);
  const objects: WordMap["objects"] = [];
  const at: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] === MATH) objects.push({ start: map[i]!, end: end(map[i]!) });
    else at.push(map[i]!);
  }
  return { words: chars.replaceAll(MATH, ""), map: at, end, objects };
}

/** A passage's Markdown as it reads on the page, on one line (a highlight in a list): `a [link](…)` is
 *  "a link", `\#` "#", `**bold**` "bold"; code keeps every character. A formula is its TeX, or with `drawn` its
 *  TeX between two marks (`FORMULA`) for a screen that draws it: a `$$` there could as well be code's own. */
export function passageText(md: string, drawn = false): string {
  return readPassage(md, drawn);
}

/** A line that is one link and nothing else, in a list or not. */
export const LINK_LINE = /^\s*(?:(?:[-*+]|\d+[.)])\s+)?\[(?:[^\]\n]|\](?!\())*\]\(\S+(?:\s+"[^"]*")?\)\s*$/;
/** What starts a new part: a heading, or a book's next chapter. */
const HEADING = /^(?:#{1,6}\s|\*\*[^*]+\*\*\s*$|<!-- chapter \d+ -->)/;
/** What heads the end of a paper, a book or a wiki page: kept for the record, not read. */
const RECORD = /^[#*\s\d.]*(?:references|bibliography|(?:(?:general|subject|name|author) )?index|further reading|(?:works|literature) cited|(?:foot|end)notes|notes and references|acknowledge?ments?|(?:supplementary|supporting|associated) (?:materials?|information|data)|(?:ethics|funding) statement|(?:author contributions?|(?:competing|conflicts? of) interests?|(?:data|code|data and code|data, materials, and software) availability)(?: statement)?)[:.]?[*\s]*$/i;
/** A letter of a book's index. */
const LETTER = /^#+\s+\p{L}\s*$/u;
/** Which lines stand under such a heading. */
export function recordLines(body: string): boolean[] {
  let record = false;
  return proseLines(body).map((line) => {
    if (HEADING.test(line)) record = RECORD.test(line) || (record && LETTER.test(line));
    return record;
  });
}
/** Whether a finish at `reached` stops partway (D100): more is left than the last few lines (credits, a sign-off).
 *  Lines that are only a link ("Other posts in this series"), references, footnotes, thanks and an index hold nothing to read,
 *  so they don't count. */
export function stopsPartway(body: string, reached: number): boolean {
  const record = recordLines(body);
  let at = 0, left = 0;
  for (const [i, line] of body.split("\n").entries()) {
    const end = at + line.length;
    if (end >= reached && !record[i] && !LINK_LINE.test(line) && !/^\[\^[^\]\s]+\]:/.test(line)) left += end + 1 - Math.max(at, reached);
    if (left > 400) return true;
    at = end + 1;
  }
  return false;
}

/** How far he has read, from one device's place: he has read what he highlighted past it, on any of them (as D382). A
 *  highlight whose words aren't where it says (a reimport lost them) holds a place in the text as it was, and doesn't count. */
export const readTo = (body: string, reached: number, marks: { exact: string; start: number; end: number }[]) =>
  Math.max(reached, ...marks.filter((a) => a.exact && body.startsWith(a.exact, a.start)).map((a) => a.end));

/** A formula in a `drawn` passage: its TeX, between two characters no text holds. */
export const FORMULA = /\u0002([^\u0003]*)\u0003/g;

/** A table's rows on one line: its cells' words, a dot between them, since the bars say nothing there. */
export const cellsOnLine = (rows: string): string =>
  rows.replace(/(?:\s*(?<!\\)\|(?:\s*:?-+:?\s*(?=\|))?)+\s*/g, " · ").replace(/^ · |(?<=^…) · | · (?=…?$)/g, "");

/** Read a source's passages with their original code spans, even when the backticks are
 *  outside the selection. Work out the code once per source and the text once per mark.
 *  The same words at another position can be prose instead. `lines`: with its lines kept. */
export function passagesIn(body: string, drawn = false, lines = false) {
  let code: Uint8Array | undefined;
  const cache = new Map<string, string>();
  return (md: string, start?: number) => {
    const key = start + ":" + md;
    let text = cache.get(key);
    if (text === undefined) {
      const here = start !== undefined && start >= 0 && body.startsWith(md, start);
      const end = here ? start + md.length : 0;
      cache.set(key, text = readPassage(md, drawn, here ? (code ??= codeOf(body)).subarray(start, end) : undefined, here ? body.slice(end, end + 40) : "", lines));
    }
    return text;
  };
}

/** `next`: what the body goes on with after the passage. */
function readPassage(md: string, drawn: boolean, context?: Uint8Array, next = "", lines = false): string {
  const { code, mask, sub, math } = shown(md, context);
  // Cut from the body, a passage has no definitions: `[text][label]` shows its text alone, and a
  // footnote mark (a raised number on the page) goes; a note's own "[^3]:" shows its number.
  for (const m of md.matchAll(FULL_REF)) {
    const at = m.index + m[1]!.length + 2;
    if (code[at] !== 1 && !mask[at]) mask.fill(1, at, m.index + m[0].length);
  }
  for (const m of md.matchAll(FOOTNOTE_REF)) {
    if (code[m.index] === 1 || mask[m.index]) continue;
    const end = m.index + m[0].length;
    if (md[end - 1] !== "]" && !/^[^\]\s]*\]/.test(next)) continue;
    if (md[end] === ":" && /^[\s>]*(?:[-*+]\s+)?$/.test(md.slice(md.lastIndexOf("\n", m.index) + 1, m.index))) {
      mask.fill(1, m.index, m.index + 2);
      mask[end - 1] = 1;
    } else mask.fill(1, m.index, end);
  }
  // A code line's own indent.
  if (lines) for (const m of md.matchAll(/^[ \t]+(?=\S)/gm)) if (code[m.index + m[0].length] === 1) mask.fill(0, m.index, m.index + m[0].length);
  const syntax = (i: number) => !mask[i] && code[i] !== 1 && !(md[i - 1] === "\\" && mask[i - 1]);
  // A closed pair of brackets that isn't a link's is text ("[1]"); one the passage's edge cuts off is a link's.
  const text = new Set<number>();
  const open: number[] = [];
  for (let i = 0; i < md.length; i++) {
    if (!syntax(i)) continue;
    if (md[i] === "[") open.push(i);
    else if (md[i] === "]" && open.length) {
      const o = open.pop()!;
      if (md[i + 1] !== "(" && md[i + 1] !== "[") text.add(o).add(i);
    }
  }
  const word = (c: string | undefined) => !!c && WORD.test(c);
  let out = "";
  for (let i = 0; i < md.length; i++) {
    const tex = math.get(i);
    if (tex) {
      const words = md.slice(i + 2, i + tex - 2);
      out += drawn ? `\u0002${words}\u0003` : words;
    }
    if (mask[i]) continue;
    const c = md[i]!;
    if (syntax(i)) {
      if (c === "`" || ((c === "[" || c === "]") && !text.has(i)) || (c === "~" && (md[i + 1] === "~" || md[i - 1] === "~"))) continue;
      if (c === "*" || c === "_") {
        // Emphasis: a run that touches a word on one side; an underscore inside a word is text.
        let a = i;
        let b = i;
        while (md[a - 1] === c) a--;
        while (md[b + 1] === c) b++;
        const before = md[a - 1];
        const after = md[b + 1];
        const flanks = (!!before && !SPACE.test(before)) || (!!after && !SPACE.test(after));
        if (flanks && !(c === "_" && word(before) && word(after))) continue;
      }
    }
    out += sub.get(i)?.text ?? c;
  }
  if (lines) return out.replace(/\n(?:[ \t]*\n)+/g, "\n").trim();
  // One line, but for a drawn formula's own: a TeX comment ends with its line.
  return out.replace(/\u0002[^\u0003]*\u0003|\s+/g, (m) => (m[0] === "\u0002" ? m : " ")).trim();
}

/** Skeleton of plain rendered text. Code keeps its literal punctuation, as the DOM index does. */
export function plainSkeleton(text: string, code = false): string {
  let out = "";
  for (const c of text) if (!skipped(c, code)) out += c;
  return out;
}


/** The letters and figures a line starts with, as a `#` link to it is matched. */
export const lineStart = (text: string) => text.slice(0, 400).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** Which of `texts`, a source's lines (its paragraphs and list items) as they show, a `#` link's id means, or -1: the
 *  first one that starts with its words, or with `~3` at its end the third. Import writes the id (`lineLinks`,
 *  ingest/markdown.ts). */
export function lineFor(texts: string[], id: string): number {
  const [words = "", nth = "1"] = id.split("~");
  const want = lineStart(words);
  let n = Number(nth);
  return want ? texts.findIndex((t) => lineStart(t).startsWith(want) && --n === 0) : -1;
}
