// Plain text has no marks for its outline, so a book or a standard saved as .txt came in as one long run of
// paragraphs: no chapters, no outline, no chapter recall (corpus breadth pass, 2026-12-14). Its layout says what
// Markdown would: a line standing alone that names a chapter, a line at the margin over an indented body, a
// page's running head and foot, a drawing made of spaces. Only layout that says so is read; text that already
// has Markdown's own headings or fences is left exactly as written.

import { byline } from "./check.ts";

/** A real Roman numeral, in capitals or small letters throughout: "I", "xiv", never "did" or "mild". */
const ROMAN = "(?=[IVXLCDM])M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})|(?=[ivxlcdm])m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})";
const WORDS = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty\\S*|thirty\\S*|forty\\S*|fifty\\S*|the (?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last)";
const KIND = "chapter|letter|part|book|volume|act|scene|canto|section|lecture|lesson";
const cased = (words: string) => words.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`);
/** "Chapter 4", "LETTER II.", "Part One: The Shore", "Book 3 — Night": the kind, its number, and at most a title
 *  after a mark, which no sentence ends ("Letter I shall write tomorrow." is a sentence). */
const CHAPTER = new RegExp(`^(?:${cased(KIND)})\\s+(?:\\d+|${ROMAN}|${cased(WORDS)})(?:[.:]?|[.:]?\\s*[—–-]\\s.{0,70}[^.,;!?]|[.:]\\s.{0,70}[^.,;!?])$`);
/** A part of a book named without a number: a heading only in a text that has numbered chapters. */
const NAMED = /^(?:preface|foreword|prologue|epilogue|introduction|afterword|appendix|contents|table of contents|conclusion|acknowledge?ments|notes|glossary|bibliography|index)\.?$/i;

const GUTENBERG_START = /^\*{3} ?START OF (?:THIS|THE) PROJECT GUTENBERG EBOOK[^\n]*\*{3}[ \t]*$/im;
const GUTENBERG_END = /^\*{3} ?END OF (?:THIS|THE) PROJECT GUTENBERG EBOOK[^\n]*$/im;

const flat = (s: string) => s.replace(/\s+/g, " ").trim();

/** Project Gutenberg's book without the licence before and after it, and the title, author and first printing its
 *  header names. Its "Release date" is the e-book's, never the book's. */
function gutenberg(text: string): { text: string; title?: string; author?: string; published?: string } {
  const start = GUTENBERG_START.exec(text);
  if (!start) return { text };
  const head = text.slice(0, start.index);
  const rest = text.slice(start.index + start[0].length);
  const end = GUTENBERG_END.exec(rest);
  // A field runs on over the lines indented under it ("Title: Frankenstein\n       or The Modern Prometheus").
  const field = (name: string) => {
    const m = new RegExp(`^${name}: (.+(?:\\n[ \\t]+\\S.*)*)`, "m").exec(head);
    return m ? flat(m[1]!) : undefined;
  };
  return { text: end ? rest.slice(0, end.index) : rest, title: field("Title"), author: field("Author"), published: field("Original publication")?.match(/\b(?:1[4-9]|20)\d\d\b(?!.*\b(?:1[4-9]|20)\d\d\b)/)?.[0] };
}

/** An RFC's or draft's header block, two columns: its authors ("R. Fielding, Ed.") down the right one, each over the
 *  place they work, and its month at the end. Its title stands centred `under` it. */
function standardHead(block = "", under = ""): { title?: string; author?: string; published?: string } {
  if (!/^(?:Request for Comments|Internet-Draft|RFC)\b/im.test(block)) return {};
  const right = block.split("\n").map((l) => (/^\s{20,}|\S {3,}(?=\S)/.test(l) ? l.trim().split(/ {3,}/).at(-1)! : ""));
  const names = right.map((r) => r.replace(/,\s*Ed(?:itor)?\.?$/, "")).filter((r) => /^(?:\p{Lu}\.[ -]?)+(?:[\p{L}'’-]+ ?){1,3}$/u.test(r));
  const month = right.findLast((r) => /^(?:\d{1,2} )?\p{Lu}\p{Ll}+ \d{4}$/u.test(r));
  const at = month ? Date.parse(`${/^\d/.test(month) ? "" : "1 "}${month} UTC`) : NaN;
  const title = under.split("\n");
  return {
    title: title.length <= 3 && title.every((l) => /^ {4,}\S/.test(l)) ? flat(under) : undefined,
    author: byline(names),
    published: Number.isNaN(at) ? undefined : new Date(at).toISOString().slice(0, /^\d/.test(month!) ? 10 : 7),
  };
}

/** A table drawn in characters as a Markdown one: boxed (`+---+` lines whose joints stand over the `|`s between
 *  cells), or in columns under a rule of dashes for each. Anything else drawn (a packet's layout, boxes and arrows)
 *  is null, and keeps its spacing. */
function drawnTable(block: string, prose: (words: string) => string): string | null {
  const drawn = block.trimEnd().split("\n");
  const cut = Math.min(...drawn.map((l) => l.match(/^ */)![0].length));
  const lines = drawn.map((l) => l.slice(cut).trimEnd());
  let rows: string[][] | undefined;
  if (lines.every((l) => /^[+|]/.test(l)) && lines.some((l) => l[0] === "|")) {
    const joints = [...lines[0]!].flatMap((c, i) => (c === "+" || c === "|" ? [i] : []));
    const rule = (l: string) => /^[+|](?:[-=]+[+|])+$/.test(l);
    const fits = lines.every((l) => l.length === lines[0]!.length && joints.every((j) => l[j] === "+" || l[j] === "|") && (rule(l) ? [...l].every((c, i) => (c !== "+" && c !== "|") || joints.includes(i)) : l.split("|").length === joints.length + 1));
    const rules = lines.filter(rule).length;
    if (joints.length < 3 || !rules || !fits) return null;
    const cells = (l: string) => joints.slice(1).map((j, i) => l.slice(joints[i]! + 1, j).trim());
    const groups: string[][] = [[]];
    for (const l of lines) rule(l) ? groups.push([]) : groups.at(-1)!.push(l);
    const kept = groups.filter((g) => g.length);
    // A rule between every two rows: a group's lines are one row, unless each fills its cells (rows between a header
    // and a total). Else only the header is ruled off, and a line with nothing in its first cell goes on with the row above.
    const ruled = kept.length > 2;
    rows = kept.flatMap((g, i) => {
      const own = g.map(cells);
      if (i === 0 || (ruled && own.slice(1).every((r) => r.some((c) => !c)))) return [own.reduce((a, b) => a.map((c, k) => `${c} ${b[k]}`.trim()))];
      return own.reduce<string[][]>((out, r) => (r[0] || !out.length ? out.push(r) : out.push(out.pop()!.map((c, k) => `${c} ${r[k]}`.trim())), out), []);
    });
  } else if (lines.length > 2 && /^-{2,}(?: +-{2,})+$/.test(lines[1]!)) {
    const starts = [...lines[1]!.matchAll(/-+/g)].map((m) => m.index);
    if (!lines.every((l) => starts.slice(1).every((s) => (l[s - 1] ?? " ") === " "))) return null;
    const cells = (l: string) => starts.map((s, i) => l.slice(s, starts[i + 1]).trim());
    rows = [lines[0]!, ...lines.slice(2)].map(cells);
    if (rows.some((r) => !r[0])) return null;
  }
  if (!rows || rows.length < 2) return null;
  const line = (r: string[]) => `| ${r.map((c) => prose(flat(c)).replace(/(?<!\\)\|/g, "\\|")).join(" | ")} |`;
  return [line(rows[0]!), `|${" --- |".repeat(rows[0]!.length)}`, ...rows.slice(1).map(line)].join("\n");
}

/** A text printed in pages (an RFC, a manual from a line printer): the foot and head of each page go, and a
 *  paragraph the page break cut in two is one again. */
function unpaged(text: string): string {
  const pages = text.split("\f");
  if (pages.length < 4) return text.replace(/\f/g, "\n");
  const lines = pages.map((p) => p.split("\n"));
  const firstText = (l: string[]) => l.findIndex((x) => x.trim());
  const lastText = (l: string[]) => l.findLastIndex((x) => x.trim());
  // A head is the run of up to three lines a page starts with, where one of them starts a third of the pages
  // and three at least (its date or title; the section's name beside them changes). A foot ends with its page
  // number, where half the pages end so: one page's last line that is only a number is its own.
  const top = (l: string[]) => {
    const a = firstText(l);
    const run = a < 0 ? [] : l.slice(a, a + 3);
    const stop = run.findIndex((x) => !x.trim());
    return { a, run: (stop < 0 ? run : run.slice(0, stop)).map(flat) };
  };
  const heads = new Map<string, number>();
  for (const l of lines.slice(1)) for (const h of new Set(top(l).run)) heads.set(h, (heads.get(h) ?? 0) + 1);
  const common = new Set([...heads].filter(([, n]) => n >= Math.max(3, (lines.length - 1) / 3)).map(([h]) => h));
  const FOOT = /(?:\[Page [\divxlc]+\]|\bPage \d+(?: of \d+)?|^\s*-? ?\d+ ?-?)\s*$/i;
  const footed = lines.filter((l) => FOOT.test(l[lastText(l)] ?? "")).length >= lines.length / 2;
  const out: string[] = [];
  lines.forEach((l, n) => {
    if (n > 0) {
      const { a, run } = top(l);
      // The lines every page repeats go; the line beside them that changes (the section's name) goes only from a
      // head of several lines, never as the lone neighbour of one repeated line.
      const repeated = run.filter((h) => common.has(h)).length;
      const head = run.map((h, k) => (common.has(h) || repeated >= 2 ? a + k : -1)).filter((k) => k >= 0);
      for (const k of head.reverse()) l.splice(k, 1);
    }
    const i = lastText(l);
    if (footed && i >= 0 && FOOT.test(l[i]!)) l.splice(i);
    const a = firstText(l);
    const b = lastText(l);
    if (a < 0) return;
    const page = l.slice(a, b + 1);
    const before = out.at(-1);
    // The same paragraph goes on: the page ended mid-sentence, and the next starts at the same indent.
    const indent = (s: string) => s.match(/^ */)![0].length;
    if (before !== undefined && !/[.:;?!)\]"”]\s*$/.test(before) && before.trim() && indent(before) === indent(page[0]!) && indent(before) > 0 && /^\s*[a-z(]/.test(page[0]!)) out.push(...page);
    else out.push(...(out.length ? [""] : []), ...page);
  });
  return out.join("\n");
}

/** A block whose spacing is its meaning: a table in columns, a drawing of boxes and arrows. */
const DRAWN = /\S {3,}\S|[-=]{2,}>|[+|][-=+]{2,}|[-=]{3,}[+|>]|<[-=]{2,}|\|.*\|/;

/** A line of notes set in columns by two blanks or more, or a tab: neither a sentence's own two after its stop, nor a list mark's. */
const COLUMNS = /^(?!\s*(?:[-*+•]|\w{1,3}[.)])\s+(?:\S+\s)*\S+$).*(?<![.!?:]["”’')]?)(?<=\S)(?:\t+| {2,})\S/;
/** Lines one after another in columns (a gloss under its words, a sound table) keep them: `text` writes the others. */
function columns(block: string, text: (words: string) => string): string {
  const runs: { lines: string[]; set: boolean }[] = [];
  for (const line of block.split("\n")) {
    const set = COLUMNS.test(line);
    if (runs.at(-1)?.set === set) runs.at(-1)!.lines.push(line);
    else runs.push({ lines: [line], set });
  }
  // Two lines whose gaps end at the same place: a slip's two blanks line up with nothing.
  const starts = (line: string) => [...line.matchAll(/(?<=\S)(?:\t+| {2,})(?=\S)/g)].map((m) => (m[0].startsWith("\t") ? -1 : m.index + m[0].length));
  for (const r of runs) r.set &&= r.lines.some((l, i) => i > 0 && starts(l).some((at) => starts(r.lines[i - 1]!).includes(at)));
  if (!runs.some((r) => r.set)) return text(block);
  return runs.map((r) => (r.set ? "```\n" + r.lines.join("\n") + "\n```" : text(r.lines.join("\n")))).join("\n");
}

/**
 * A plain text as Markdown that reads the same: chapter lines and margin headings become headings, a page's
 * running head and foot go, a drawn table is a table, other drawings keep their spacing. `title`, `author` and
 * `published` are what the text itself names.
 * `markdown` says the text already is Markdown and was left as written. `prose` writes a run of words (a
 * paragraph, a heading) for where it goes: a web page's text has its Markdown characters escaped, a file's is
 * left as its author typed it, as a .txt always was.
 */
export function plainText(raw: string, prose: (words: string) => string = (w) => w): { body: string; title?: string; author?: string; published?: string; markdown?: true } {
  const g = gutenberg(raw.replace(/\r\n?/g, "\n"));
  // Markdown in a .txt (Pandoc's manual) is already what it should be.
  if (/^#{1,6} \S|^(?:`{3,}|~{3,})|^[^\n]+\n(?:={3,}|-{3,})[ \t]*$/m.test(g.text)) return { ...g, body: g.text, markdown: true };
  const text = unpaged(g.text);
  const blocks = text.replace(/[ \t]+$/gm, "").split(/\n{2,}/).filter((b) => b.trim());
  const all = blocks.flatMap((b) => b.split("\n"));
  // A body set in from the margin (an RFC's three spaces): what stands at the margin alone is a heading.
  const indents = all.map((l) => l.match(/^ */)![0].length);
  const setIn = indents.filter((n) => n >= 2).length > all.length * 0.6;
  const body = setIn ? [...indents.filter((n) => n >= 2).reduce((m, n) => m.set(n, (m.get(n) ?? 0) + 1), new Map<number, number>())].sort((a, b) => b[1] - a[1])[0]![0] : 0;
  const numbered = blocks.filter((b) => !b.includes("\n") && CHAPTER.test(b.trim())).length >= 2;
  // A book of stories numbers their titles ("I. A SCANDAL IN BOHEMIA"): in capitals throughout, and counted from the
  // first up, so a list's items or a name's initial are not taken for them.
  const STORY = new RegExp(`^(${ROMAN})\\. (?=.*\\p{Lu}{2})[^\\p{Ll}]{3,70}$`, "u");
  const stories = blocks.filter((b) => !b.includes("\n")).map((b) => STORY.exec(b.trim())?.[1]).filter(Boolean);
  const told = stories[0] === "I" && stories[1] === "II" && stories[2] === "III";
  // The page's width: its longest lines.
  const WIDTH = Math.max(...all.map((l) => l.length), 0);
  // Lines an editor filled to one width are a paragraph, and most are near it. Else the writer ended each by hand
  // (notes), and one whose next word still fit stays a line of its own.
  const ended = blocks.flatMap((b) => b.split("\n").slice(0, -1)).map((l) => l.length).sort((x, y) => x - y);
  const full = ended[Math.floor(ended.length * 0.9)] ?? 0;
  const byHand = !setIn && (full < 45 || ended[ended.length >> 1]! < full * 0.8);
  const kept = (b: string) => b.replace(/^(.*)\n(?=\s*(?![-*+>|]|\d+[.)] )(\S+))/gm, (all, line: string, next: string) => (line.length + next.length < full ? `${line}  \n` : all));
  const head = standardHead(blocks[0], blocks[1]);
  let titled = head.title;
  const out = blocks.map((b) => {
    const table = drawnTable(b, prose);
    if (table) return table;
    const one = !b.includes("\n");
    const line = b.trim();
    if (one && numbered && (CHAPTER.test(line) || NAMED.test(line))) return `## ${prose(flat(line))}`;
    if (one && told && STORY.test(line)) return `## ${prose(flat(line))}`;
    const depth = /^(\d+(?:\.\d+)*)\.?\s+\p{Lu}/u.exec(line)?.[1]!.split(".").length;
    const set = b.match(/^ */)![0].length;
    const centred = set >= body + 3 && Math.abs(set - (WIDTH - set - line.length)) <= 4;
    if (one && setIn && line.length <= 80 && !/\.{4,}|[,;]$/.test(line) && !DRAWN.test(line)) {
      // A numbered section, at the margin or centred, that no sentence ends (a step in a list is set in with the
      // body and ends with a stop); or a line of words alone at the margin.
      if (depth && (set === 0 || centred) && !/[a-z][.!?]$/.test(line)) return `${"#".repeat(Math.min(6, depth + 1))} ${prose(flat(line))}`;
      if (set === 0 && /^\p{L}/u.test(line) && !/[.:]$|:\s+\d+$/.test(line)) return `## ${prose(flat(line))}`;
      // A centred line is a title or a caption: words, not layout.
      if (set < body + 3 || centred) {
        if (!g.title && !titled && centred && line.split(" ").length >= 3) titled = flat(line);
        return prose(line);
      }
    }
    const lines = b.split("\n");
    // Spacing that is the meaning (a table, a drawing), or short lines set further in (a grammar, an example).
    const short = lines.map((l) => l.trim().length).sort((x, y) => x - y)[lines.length >> 1]! < 45;
    if (setIn && (lines.some((l) => DRAWN.test(l.trimStart())) || (short && set >= body + 3))) {
      const cut = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)![0].length));
      return "```\n" + lines.map((l) => l.slice(cut)).join("\n") + "\n```";
    }
    if (byHand) return columns(b, (words) => prose(kept(words)));
    return prose(setIn ? lines.map((l) => l.trimStart()).join("\n") : b);
  });
  // Lines of one grammar or example stand in one block, as they did.
  const joined = out.join("\n\n").replace(/\n```\n\n```\n/g, "\n\n");
  return { ...g, author: g.author ?? head.author, published: g.published ?? head.published, ...(titled ? { title: titled } : {}), body: joined + "\n" };
}
