// Plain text has no marks for its outline, so a book or a standard saved as .txt came in as one long run of
// paragraphs: no chapters, no outline, no chapter recall (corpus breadth pass, 2026-12-14). Its layout says what
// Markdown would: a line standing alone that names a chapter, a line at the margin over an indented body, a
// page's running head and foot, a drawing made of spaces. Only layout that says so is read; text that already
// has Markdown's own headings or fences is left exactly as written.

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

/** Project Gutenberg's book without the licence before and after it, and the title and author its header names. */
function gutenberg(text: string): { text: string; title?: string; author?: string } {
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
  return { text: end ? rest.slice(0, end.index) : rest, title: field("Title"), author: field("Author") };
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

/**
 * A plain text as Markdown that reads the same: chapter lines and margin headings become headings, a page's
 * running head and foot go, drawings keep their spacing. `title` and `author` are what the text itself names.
 * `markdown` says the text already is Markdown and was left as written. `prose` writes a run of words (a
 * paragraph, a heading) for where it goes: a web page's text has its Markdown characters escaped, a file's is
 * left as its author typed it, as a .txt always was.
 */
export function plainText(raw: string, prose: (words: string) => string = (w) => w): { body: string; title?: string; author?: string; markdown?: true } {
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
  // The page's width: its longest lines.
  const WIDTH = Math.max(...all.map((l) => l.length), 0);
  let titled: string | undefined;
  const out = blocks.map((b) => {
    const one = !b.includes("\n");
    const line = b.trim();
    if (one && numbered && (CHAPTER.test(line) || NAMED.test(line))) return `## ${prose(flat(line))}`;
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
    return prose(setIn ? lines.map((l) => l.trimStart()).join("\n") : b);
  });
  // Lines of one grammar or example stand in one block, as they did.
  const joined = out.join("\n\n").replace(/\n```\n\n```\n/g, "\n\n");
  return { ...g, ...(titled ? { title: titled } : {}), body: joined + "\n" };
}
