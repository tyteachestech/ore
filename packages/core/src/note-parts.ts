// A note's prose and its parts, with no imports: the app reads them too (the skill page's Recall per part).

// The note's lines, with those inside fenced code blocks emptied: a `# comment` or a link
// written there is code, not a heading or a link (the editor shows it as text).
export function proseLines(text: string): string[] {
  let fence: string | null = null;
  return text.split("\n").map((line) => {
    const f = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (f && f[1]![0] === fence[0] && f[1]!.length >= fence.length && !line.slice(f[0].length).trim()) fence = null;
      return "";
    }
    if (f && !(f[1]![0] === "`" && line.slice(f[0].length).includes("`"))) {
      fence = f[1]!;
      return "";
    }
    return line;
  });
}

/** A note's prose lines without its comments, which nothing shows: a `## ` in one is no part. */
export const noteLines = (text: string): string[] =>
  proseLines(text).join("\n").replace(/^[ \t]*(?:(?:[-*+]|\d+[.)]|>)[ \t]+)*<!--[\s\S]*?-->/gm, (c) => c.replace(/[^\n]/g, "")).split("\n");

/** One part of a skill note: a heading and the lines under it, up to the next heading of its level or above.
 *  A part's lines are the ones with words in them, list marks and quote marks taken off, a paragraph as its sentences, so a line is an idea to recall. */
export interface NotePart {
  heading: string;
  depth: number;
  lines: string[];
}

/** A line as the words he wrote: the editor's block markup (D38) is how the file stores a toggle or a callout, not a
 *  line of his. A toggle's summary keeps its title, its `</details>` and a callout's `[!kind]` go, a picture
 *  counts by its description (none, or a drawing's own "Diagram", no line) and a link by its words: "</details>" was listed as a line he left out. */
function words(l: string): string {
  const summary = l.match(/^<details>\s*<summary>(?:<h[1-6]>)?([\s\S]*?)(?:<\/h[1-6]>)?<\/summary>$/);
  if (summary) return summary[1]!.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
  if (l.startsWith("<!--") || l === "</details>" || /^\[!\w+\]$/.test(l)) return "";
  return l.replace(/!\[Diagram\]\([^)]*\)/g, "").replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\[((?:[^\]\\]|\\.)*)\]\((?:ore|https?):(?:[^()]|\([^()]*\))*\)/g, "$1").trim();
}

/** Text that ends in an abbreviation, whose full stop ends no sentence: an initial or a run of them (J. R., U.S.), or a
 *  title, a reference or a month before a name or a number. "etc." is left out, as it often ends a sentence. */
export const ABBREV = /(?:^|[\s(\[“"'])(?:\p{Lu}|(?:\p{L}\.)+\p{L}|Mr|Mrs|Ms|Mx|Dr|Prof|Sr|Jr|St|Mt|Gen|Gov|Col|Capt|Lt|Sgt|Rev|Hon|Pres|Sen|Rep|No|Nos|Vol|Fig|Figs|Eq|Ch|Sec|pp?|vs|al|Inc|Ltd|Co|Corp|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.\s*$/u;

/** A line's sentences: in prose each is an idea of its own, where a whole paragraph counted as recalled for its first
 *  one. One goes on after an abbreviation, and before a lowercase word. A full-width stop needs no space after it, but
 *  one inside a quote does: 「行こう。」と彼は言った。 is one sentence. */
const sentences = (l: string): string[] =>
  l.split(/(?<=[.!?][)\]"'”’*_]*)\s+(?!\p{Ll})|(?<=[。！？][」』）】”’*_]*)\s+|(?<=[。！？][）】*_]*)(?![\s。！？」』）】”’*_])/u).reduce<string[]>((out, s) => (ABBREV.test(out.at(-1) ?? "") ? [...out.slice(0, -1), `${out.at(-1)} ${s}`] : [...out, s]), []);

/** A dig kept in the note (D325; "Goal try" before it). A recall itself, under a date, which is no cue for another. */
export const DIG = /^(?:Goal try|Dig), (\d{4}-\d{2}-\d{2})$/;

/** The parts of a skill note, in order (D440: each has Recall). Code blocks are neither headings nor lines, nor are a dig's words. */
export function noteParts(text: string): NotePart[] {
  const prose = noteLines(text);
  const heads = partHeads(prose);
  const endOf = (k: number) => heads.slice(k + 1).find((n) => n.depth <= heads[k]!.depth)?.i ?? prose.length;
  heads.forEach((h, k) => void (DIG.test(h.heading) && prose.fill("", h.i + 1, endOf(k))));
  return heads.map((h, k) => {
    const end = endOf(k);
    const raw = prose.slice(h.i + 1, end).map((l) => (/^#{1,6} /.test(l) ? "" : l.replace(/^\s*(?:[-*+]|\d+[.)]|>)\s+(?:\[[ xX]\]\s+)?/, "").trim()));
    const said = raw.map(words);
    // Two links of the same words ("Demo") keep their addresses: a line he marks as left out is found by what it says.
    const lines = said.flatMap((l, i) => (l && raw[i]!.includes("](") && said.some((o, j) => o === l && raw[j] !== raw[i]) ? raw[i]! : l.startsWith("|") ? l : sentences(l)))
      .filter((l) => /[\p{L}\p{N}]/u.test(l) && !/^(\|[-:| ]+\||<!--)/.test(l));
    return { heading: h.heading, depth: h.depth, lines };
  });
}

/** A part as he wrote it, its heading, code and pictures with it: what copying it gives. */
export function partText(text: string, i: number): string {
  const heads = partHeads(noteLines(text)), h = heads[i];
  if (!h) return "";
  const end = heads.slice(i + 1).find((n) => n.depth <= h.depth)?.i;
  return text.split("\n").slice(h.i, end).join("\n").trim();
}

/** The part headings among a note's prose lines (levels 1 to 3, closing #s off), with their line numbers. */
export function partHeads(prose: string[]): { i: number; depth: number; heading: string }[] {
  return prose.flatMap((l, i) => {
    const m = l.match(/^(#{1,3}) +(.*\S)/);
    return m ? [{ i, depth: m[1]!.length, heading: m[2]!.replace(/\s+#+\s*$/, "") }] : [];
  });
}
