import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { splitTags } from "./blocks";

// D38: saving from the editor must not change lines he did not edit. The editor rewrites
// Markdown in its own style (bullets, escapes, breaks), so each top-level block it emits
// unchanged is replaced by that block's original text, along with the original spacing
// between two such blocks; inside a block he edited, each line he did not edit keeps its
// original text (see `keepLines`).

const parser = unified().use(remarkParse).use(remarkGfm);
/** The last few texts parsed: every save parses the note as loaded and as the editor first wrote it, which don't
 *  change while it is open, and in WebKit an 8,000-word note took 0.5 s to parse three times at each pause in his typing. */
const parsed = new Map<string, ReturnType<typeof parser.parse>>();
function parse(md: string) {
  let tree = parsed.get(md);
  if (!tree) {
    tree = parser.parse(md);
    if (parsed.size >= 6) parsed.delete(parsed.keys().next().value!);
  }
  parsed.delete(md);
  parsed.set(md, tree);
  return tree;
}

type Blocks = { text: string[]; gaps: string[]; types: string[] }; // gaps[0] before the first block, gaps[n] after the last

// A link reference definition (`[p]: https://…`) is no block to the editor, which resolves the
// links that use it and drops the line. Here it stays part of the gap around it, so it is kept
// with its neighbours; one whose neighbour was edited goes to the end of the note (see below).
const isDef = (n: { type: string }) => n.type === "definition";

function blocks(md: string): Blocks {
  const nodes = parse(md).children.filter((n) => !isDef(n));
  const text: string[] = [];
  const gaps: string[] = [];
  const types: string[] = [];
  let at = 0;
  for (const n of nodes) {
    let start = n.position!.start.offset!;
    // A toggle's tag is a block of its own to the editor, also with no blank line before the next.
    for (const part of n.type === "html" ? splitTags(md.slice(start, n.position!.end.offset!)) : [null]) {
      const end = part === null ? n.position!.end.offset! : start + part.length;
      gaps.push(md.slice(at, start));
      text.push(md.slice(start, end));
      types.push(n.type);
      at = end;
      start = end + 1;
    }
  }
  gaps.push(md.slice(at));
  return { text, gaps, types };
}

/** The link reference definitions of `md`, each as written. */
function definitions(md: string): string[] {
  return parse(md).children.filter(isDef).map((n) => md.slice(n.position!.start.offset!, n.position!.end.offset!));
}

/** `out` with every definition of `original` it lost added at the end, where unedited blocks still find them. */
function keepDefinitions(original: string, out: string): string {
  const have = new Set(definitions(out));
  const lost = definitions(original).filter((d) => !have.has(d));
  if (!lost.length) return out;
  return `${out.replace(/\n*$/, "")}\n\n${lost.join("\n")}\n`;
}

/** For each block of `b`, the index of the equal block of `a` on a longest common subsequence, or -1. */
function lcs(a: string[], b: string[]): number[] {
  const L = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) L[i]![j] = a[i] === b[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
  const out = new Array<number>(b.length).fill(-1);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) out[j++] = i++;
    else if (L[i + 1]![j]! >= L[i]![j + 1]!) i++;
    else j++;
  }
  return out;
}

// A line's bullets, numbers, quote marks and indent: what the editor writes in its own style.
const PREFIX = /^(?:[ \t]*(?:[-*+]|\d+[.)]|>)(?=[ \t]|$))*[ \t]*/;
const tree = (md: string) => JSON.stringify(parser.parse(md), (k, v) => (k === "position" ? undefined : v));

/** Where the block at `i` of `m` (an LCS pairing) took the place of exactly one block, that block's index; else -1. */
function replaced(m: number[], i: number, count: number): number {
  const lo = i ? m[i - 1]! : -1;
  const hi = i < m.length - 1 ? m[i + 1]! : count;
  return (i && lo < 0) || hi < 0 || hi - lo !== 2 ? -1 : lo + 1;
}

/**
 * The editor's text for a block he edited, with each line he did not edit back as written
 * (`original` and `base` are that block before the edit, line for line), and an edited line
 * keeping its original bullet and indent. The editor's own text when the result would read
 * differently from it.
 */
function keepLines(original: string, base: string, edited: string): string {
  const o = original.split("\n");
  const b = base.split("\n");
  const e = edited.split("\n");
  if (o.length !== b.length) return edited;
  const m = lcs(b, e);
  // A note written with Windows line endings: a line he edited ends the same way as its neighbours.
  const crlf = o.length > 1 && o.slice(0, -1).every((l) => l.endsWith("\r"));
  const out = e.map((line, i) => {
    if (m[i]! >= 0) return o[m[i]!]!;
    const k = replaced(m, i, b.length);
    const p = line.match(PREFIX)![0];
    const kept = k >= 0 && b[k]!.match(PREFIX)![0] === p ? o[k]!.match(PREFIX)![0] + line.slice(p.length) : line;
    return crlf && i < e.length - 1 && !kept.endsWith("\r") ? kept + "\r" : kept;
  });
  const kept = out.join("\n");
  return tree(kept) === tree(edited) ? kept : edited;
}

/** The editor read a note that has text as empty (it could not parse it): it must not be edited as if empty. */
export const unreadable = (original: string, base: string) => blocks(original).text.length > 0 && !blocks(base).text.length;

/**
 * `original` is the file as loaded, `base` the editor's Markdown for it before any edit, and
 * `edited` the editor's Markdown now. Returns `edited` with every untouched block restored to
 * its original text; `original` itself when nothing changed.
 */
export function keepUnedited(original: string, base: string, edited: string): string {
  if (edited === base) return original;
  const o = blocks(original);
  const b = blocks(base);
  const e = blocks(edited);
  // An editor that opened a note with text as empty failed to read it: what it saves would erase it.
  if (!b.text.length && o.text.length) return original;
  // Blocks of the original and of its re-serialization pair up by position; if the editor
  // merged or split one (rare), fall back to its own output.
  if (o.text.length !== b.text.length || !e.text.length) return keepDefinitions(original, edited);
  const m = lcs(b.text, e.text);
  const join = (m: number[]) => {
    const used = new Set<number>();
    const gap = (g: number) => (used.add(g), o.gaps[g]!);
    // An original gap beside an edited block is not kept, but the definitions in it are, each once.
    const defs = (g: number) => {
      if (used.has(g)) return "";
      used.add(g);
      return definitions(o.gaps[g]!).join("\n");
    };
    const lead = m[0] === 0 ? gap(0) : defs(0);
    let out = lead && m[0] !== 0 ? `${lead}\n\n` : lead;
    // A block he edited in place (`replaced`) keeps the spacing around it as written: its line endings (CRLF, F-new-note-spacing)
    // and blank lines; one with a definition in it is the editor's, as before.
    const at = (i: number) => (m[i]! >= 0 ? m[i]! : replaced(m, i, o.text.length));
    const plain = (g: number) => !definitions(o.gaps[g]!).length;
    e.text.forEach((t, i) => {
      const cur = m[i]!;
      if (i > 0) {
        const prev = m[i - 1]!;
        // Between blocks the editor writes one blank line (an empty paragraph would add more).
        if (prev >= 0 && cur === prev + 1) out += gap(cur);
        else if (at(i - 1) >= 0 && at(i) === at(i - 1) + 1 && plain(at(i))) out += gap(at(i));
        else out += `\n\n${[prev >= 0 ? defs(prev + 1) : "", cur >= 0 ? defs(cur) : ""].filter(Boolean).map((d) => `${d}\n\n`).join("")}`;
      }
      const k = cur >= 0 ? cur : replaced(m, i, o.text.length);
      // A block's last line ends before its trailing spaces, which Markdown counts as the gap after it.
      out += cur >= 0 ? o.text[cur]! : k >= 0 ? keepLines(o.text[k]! + o.gaps[k + 1]!.match(/^[ \t]*/)![0], b.text[k]!, t) : t;
    });
    const last = m[e.text.length - 1]!;
    // The note's end as written, a missing last newline too, when its last block is the one he edited.
    if (last === o.text.length - 1 || (at(e.text.length - 1) === o.text.length - 1 && plain(o.text.length))) return out + gap(o.text.length);
    const tail = [last >= 0 ? defs(last + 1) : "", defs(o.text.length)].filter(Boolean).join("\n");
    return `${out}\n${tail ? `\n${tail}\n` : ""}`;
  };
  // An original block beside one the editor wrote can read differently from how the editor
  // meant it: two lists with the same bullet merge into one, so the editor alternates bullets
  // there. Where the blocks no longer parse as the editor's, its own text goes on both sides
  // of each such seam; failing that, its whole output.
  const same = (md: string) => blocks(md).types.join() === e.types.join();
  let out = join(m);
  if (same(out)) return keepDefinitions(original, out);
  const kept = m.map((k, i) => (k >= 0 && (m[i - 1] ?? 0) >= 0 && (m[i + 1] ?? 0) >= 0 ? k : -1));
  out = join(kept);
  return keepDefinitions(original, same(out) ? out : edited);
}
