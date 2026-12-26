import { visibleWords } from "../marks.ts";
import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import { locate } from "../anchoring.ts";
import { readAnnotations } from "../annotations.ts";
import { withIndex, type LibraryIndex } from "../db.ts";
import { bookText } from "../ingest/front-matter.ts";
import { findItem, type Item } from "../items.ts";
import type { Library } from "../library.ts";
import { readNotes, skillNotesPath } from "../notes.ts";
import { loadSkills } from "../skills.ts";
import { runAgent, type Usage } from "./adapter.ts";

// Ask your library: a question answered from across his sources, every claim cited to the passage it
// came from. Retrieval is the FTS5 index (no embeddings): the sources that hold any of the question's
// words, cut into passages, ranked by how many of its rarer words each passage holds.

const STOP = new Set("a an and are as at be been but by can could did do does for from had has have how i if in into is it its me my of on or our so than that the their them then there these they this those to was we were what when where which who whom why will with would you your about tell explain say said says".split(" "));

/** A text's words, small and in one Unicode form, as the index keeps them. A word keeps its marks: Hindi writes most
 *  vowels as marks inside it (F1417). */
const wordsOf = (s: string): string[] => s.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/** The words worth searching for, cut to a stem so "spacing" finds "spaced" and "space". */
export function queryTerms(text: string): string[] {
  const words = wordsOf(text).filter((w) => w.length > 1 && !STOP.has(w));
  return [...new Set(words.map(stem))];
}
/** A word cut to a stem matched as a prefix: "memories" and "memory" become "memor", "studying" and
 *  "study" "stud", "quizzing" "quiz", "boxes" "box", "days" "day", while "notes" stays "note" (not "not").
 *  A stem keeps at least three letters, and -y only goes after four, so "very" and "added" don't shrink
 *  to prefixes of unrelated words ("ver", "ad"). */
export function stem(w: string): string {
  const ies = w.replace(/(?<=\p{L}{3})(?:ies|ied)$|(?<=\p{L}{2}[^aeiou])ying$/u, "");
  if (ies !== w) return ies;
  // A doubled last letter left by -ing or -ed goes back to one (quizz, stopp), except ll and ss (call, miss) and when two letters would be left (add).
  const ing = w.replace(/(?<=\p{L}{3})(?:ing|ed)$/u, "");
  if (ing !== w) return ing.replace(/(?<=\p{L}{2})([b-df-hj-km-rt-z])\1$/u, "$1");
  const y = w.replace(/(?<=\p{L}{4})l?y$/u, "");
  if (y !== w) return y;
  return w.replace(/(?<=\p{L}{2}(?:s|x|z|ch|sh))es$/u, "").replace(/(?<=\p{L}{2}[^s])s$/u, "");
}

/** How many passages go to the AI: 14 kept every question's evidence in a 250-source library, where 10
 *  lost three to sources that repeat the question's words (about 1.5k more input tokens a turn). */
export const PASSAGES = 14;

/** `from`: his own writing, not a source's text (F1009): a source's note, a highlight's note (`ref` its id) or a
 *  skill's note (`ref` the skill; `item` is empty, `title` the skill's name). Its `start` and `end` are places
 *  in that note, never in the source. */
export interface Passage { id: string; item: string; title: string; heading: string; text: string; start: number; end: number; from?: "note" | "highlight" | "skill"; ref?: string }

/** Whether two passages are the same stretch of the same text: a note's offsets can equal a source's. */
export const samePassage = (a: Passage, b: Passage) => a.item === b.item && a.start === b.start && a.end === b.end && a.from === b.from && a.ref === b.ref;

/** What a note's passages are filed under, in the list he reads and for the AI. */
export const NOTE_HEADING = "Your note";

/** A passage as the AI gets it: one of his notes says so, or his own question came back to him as the source's words. */
export const given = ({ id, title, heading, text, from }: Passage) => ({ id, source: title, heading, ...(from ? { what: "his own note, not the source's text" } : {}), text });

/** The text a passage was cut from, as it reads now ("" once it is gone). */
export function passageText(lib: Library, p: Pick<Passage, "item" | "from" | "ref">): string {
  try {
    if (p.from === "skill") { const f = skillNotesPath(lib, p.ref!); return existsSync(f) ? readFileSync(f, "utf8") : ""; }
    const item = findItem(lib, p.item);
    if (p.from === "note") return readNotes(item);
    if (p.from === "highlight") {
      const a = readAnnotations(item).find((x) => x.id === p.ref);
      return a ? visibleWords(a) : "";
    }
    return item.body;
  } catch {
    return "";
  }
}

/** A source's passages as evidence of what it says. A book's publisher's pages speak about it, not for it: a praise
 *  blurb was cited as what the book says (F2364). */
export function sourcePassages(item: Item) {
  const [from, to] = item.meta.type === "epub" ? bookText(item.body) : [0, undefined];
  return splitPassages(item.body.slice(from, to)).map((p) => ({ ...p, start: p.start + from, end: p.end + from }));
}

/** His notes cut into passages: the ones the index says hold the words, or every one of the sources in `only`. */
function notePassages(lib: Library, terms: string[], only: string[] | undefined, index?: LibraryIndex): (Omit<Passage, "id"> & { archived: boolean })[] {
  const rows = only
    ? only.flatMap((item) => [{ kind: "notes" as const, ref: item, item }, { kind: "annotation" as const, ref: "", item }])
    // More rows than are kept: a highlight is indexed by its words and its source's title too, and one with no note
    // gives nothing, so 24 of those must not crowd a real note out (real-use round 5).
    : withIndex(lib, index, (idx) => idx.notesMatching(terms, 400));
  const out: (Omit<Passage, "id"> & { archived: boolean })[] = [];
  const cut = (text: string, base: Omit<Passage, "id" | "heading" | "text" | "start" | "end"> & { archived: boolean }) => {
    for (const p of splitPassages(text)) out.push({ ...base, heading: NOTE_HEADING, text: p.text, start: p.start, end: p.end });
  };
  const seen = new Set<string>();
  let gave = 0;
  for (const r of rows) {
    if (!only && gave >= 24) break;
    const before = out.length;
    try {
      if (r.kind === "skill-notes") {
        const skill = loadSkills(lib).skills.find((s) => s.id === r.ref);
        if (skill) cut(passageText(lib, { item: "", from: "skill", ref: r.ref }), { item: "", title: skill.name, from: "skill", ref: r.ref, archived: !!skill.archived });
        continue;
      }
      // Once each: a copied folder's note is in the index twice.
      if (r.kind === "notes" && seen.has(r.item!)) continue;
      const item = findItem(lib, r.item!);
      const base = { item: item.meta.id, title: item.meta.title, archived: !!item.meta.archived_at };
      if (r.kind === "notes") {
        cut(readNotes(item), { ...base, from: "note" });
        seen.add(item.meta.id);
      }
      // One highlight the index named, or every highlight of a source in `only`.
      else for (const h of readAnnotations(item)) {
        if ((r.ref && h.id !== r.ref) || seen.has(h.id)) continue;
        const note = visibleWords(h);
        if (!note.trim()) continue;
        seen.add(h.id);
        out.push({ ...base, from: "highlight", ref: h.id, heading: NOTE_HEADING, text: note.trim(), start: note.indexOf(note.trim()), end: note.indexOf(note.trim()) + note.trim().length });
      }
    } catch { /* gone since the index was built */ }
    if (out.length > before) gave++;
  }
  return out;
}

const LIST = /^\s*(?:[-*+]|\d+[.)])\s/;

/** A block of a contents page: links (a chapter's name linked to it), or lines of a few words each, the chapters' names. */
const contentsLike = (t: string) => {
  const linked = (t.match(/\[[^\]]*\]\([^)]*\)/g) ?? []).join(" ").split(/\s+/).length;
  const words = t.split(/\s+/).length;
  return linked * 2 > words || t.split("\n").every((l) => l.split(/\s+/).length <= 12);
};

/** A source's body cut into passages: paragraphs (short ones, and a list with its lead-in, joined to the one before under the
 *  same heading), each with its heading and its place in doc.md. Page markers and bare images are left out. */
export function splitPassages(body: string): Omit<Passage, "id" | "item" | "title">[] {
  const out: Omit<Passage, "id" | "item" | "title">[] = [];
  let heading = "";
  let contents = false;
  for (const m of body.matchAll(/(?:[^\n]*\S[^\n]*(?:\n|$))+/g)) {
    const t = m[0].trim();
    const start = m.index + m[0].indexOf(t);
    const end = start + t.length;
    if (/^#{1,6}\s/.test(t) && !t.includes("\n")) {
      heading = t.replace(/^#+\s*/, "").replace(/\\/g, "");
      contents = /^(?:table of )?contents$/i.test(heading.replace(/[*_]/g, "").trim());
      continue;
    }
    if (/^<!--[^]*-->$/.test(t) || /^!\[[^\]]*\]\([^)]*\)$/.test(t)) continue;
    // A book's contents page names every chapter and says nothing: it matched a question's words and was cited or
    // offered to read (F2304, Good Strategy/Bad Strategy's contents for "bad strategy"). Only its
    // short lines and links go: the first paragraph of prose under it is text again, so a book with no heading after
    // its contents keeps the rest.
    if (contents && !contentsLike(t)) contents = false;
    if (contents) continue;
    const last = out[out.length - 1];
    const words = last ? last.text.split(/\s+/).length : 0;
    // A list item stays with the list and the line leading into it, up to a long passage.
    const list = LIST.test(t) && !!last && (/:\s*$/.test(last.text) || LIST.test(last.text.slice(last.text.lastIndexOf("\n") + 1))) && words < 250;
    if (last && last.heading === heading && (words < 40 || list)) {
      last.text = body.slice(last.start, end);
      last.end = end;
    } else out.push({ heading, text: t, start, end });
  }
  return out;
}

// A comparison can fill the shortlist with a single subject (F729). Keep the six strongest
// overall results and let each side nominate one source. Prefer the whole clause. If the same
// sources win again, look for evidence for a distinct term. Never open more than eight files.
function sourceCandidates(index: LibraryIndex, question: string, terms: string[]): string[] {
  const ranked = index.sourcesMatching(terms, 8);
  if (ranked.length < 8) return ranked;
  const parts = question.split(/\b(?:and|versus|vs)\b/i).map(queryTerms).filter((part) => part.length);
  if (parts.length < 2) return ranked;
  const picks = new Set(ranked.slice(0, 6));
  for (const part of parts.slice(-2)) {
    // Bound the additional index lookups even when the question includes earlier chat turns.
    const alternatives = part.length > 1 ? part.slice(0, 4).map((t) => [t]) : [];
    for (const query of [part, ...alternatives]) {
      const best = index.sourcesMatching(query, 1)[0];
      if (best && !picks.has(best)) {
        picks.add(best);
        break;
      }
    }
  }
  return [...new Set([...picks, ...ranked])].slice(0, 8);
}

/** The passages most likely to answer the question: up to `max` in all, at most five per source.
 *  `only` searches that one source (no cap per source) or those sources instead of the whole library
 *  (the tutor's "this source", or the sources he @-mentioned). */
export function retrieve(lib: Library, question: string, max = PASSAGES, only?: string | string[], index?: LibraryIndex): Passage[] {
  const terms = queryTerms(question);
  if (!terms.length) return [];
  // Once each: a copied folder's source is in the index twice.
  const ids = new Set(only === undefined ? withIndex(lib, index, (idx) => sourceCandidates(idx, question, terms)) : [only].flat());
  // Link targets and footnote marks aren't words he reads; a word in the title or heading counts as half a match.
  const tokens = (s: string) => wordsOf(s.replace(/\]\([^)]*\)|\[\^\d+\]/g, " "));
  const words = (s: string) => new Set(tokens(s));
  const cands: (Passage & { tf: Map<string, number>; len: number; around: Set<string>; note: boolean; archived: boolean })[] = [];
  for (const id of ids) {
    let item;
    try { item = findItem(lib, id); } catch { continue; } // gone since the index was built
    for (const p of sourcePassages(item)) {
      const ts = tokens(p.text);
      const tf = new Map(terms.map((t) => [t, ts.filter((w) => w.startsWith(t)).length]));
      cands.push({ ...p, id: "", item: item.meta.id, title: item.meta.title, tf, len: ts.length, around: words(`${item.meta.title} ${p.heading}`), note: p.text.startsWith("[^"), archived: !!item.meta.archived_at });
    }
  }
  // What he wrote himself counts as his sources' text does (F1009): the title around it counts, "Your note" doesn't.
  for (const { archived, ...p } of notePassages(lib, terms, only === undefined ? undefined : [only].flat(), index)) {
    const ts = tokens(p.text);
    const tf = new Map(terms.map((t) => [t, ts.filter((w) => w.startsWith(t)).length]));
    cands.push({ ...p, id: "", tf, len: ts.length, around: words(p.title), note: false, archived });
  }
  const has = (ws: Set<string>, t: string) => [...ws].some((w) => w.startsWith(t));
  // How rare a word is, and how long a passage runs, are measured on the sources' own text: his notes are scored
  // by the same measure and never change how two passages of a source rank against each other.
  const texts = cands.some((c) => !c.from) ? cands.filter((c) => !c.from) : cands;
  const idf = new Map(terms.map((t) => [t, Math.log(1 + texts.length / (1 + texts.filter((c) => c.tf.get(t)).length))]));
  // BM25 over passages: a word said again counts for less each time, and a long passage's matches count
  // for less than a short one's, so a passage about the question beats a long one that mentions it once.
  const avg = texts.reduce((s, c) => s + c.len, 0) / (texts.length || 1);
  const k1 = 1.2;
  const b = 0.75;
  const bm25 = (c: (typeof cands)[number], t: string) => {
    const f = c.tf.get(t)!;
    // Never less than the title or heading alone would give (a long passage's one mention can fall below half).
    return Math.max(f ? (f * (k1 + 1)) / (f + k1 * (1 - b + (b * c.len) / avg)) : 0, has(c.around, t) ? 0.5 : 0);
  };
  const scored = cands
    .map((c) => {
      const relevance = terms.reduce((s, t) => s + idf.get(t)! * bm25(c, t), 0);
      // Footnotes count half. Archived passages count half too: at scale, a new archived match
      // filled five of the fourteen places and displaced the answer from an active source.
      return { c, score: relevance * (c.note ? 0.5 : 1) * (c.archived ? 0.5 : 1) };
    })
    .filter((x) => x.score > 0 && terms.some((t) => x.c.tf.get(t)))
    .sort((a, b) => b.score - a.score || Number(a.c.archived) - Number(b.c.archived));
  const per = new Map<string, number>();
  let notes = 0;
  const out: Passage[] = [];
  for (const { c } of scored) {
    if (out.length >= max) break;
    const of = c.item || `skill ${c.ref}`;
    if (typeof only !== "string" && (per.get(of) ?? 0) >= 5) continue;
    // His notes take a third of the places at most across the library: many on one topic must not push the
    // sources' own evidence out.
    if (only === undefined && c.from && (notes += 1) > Math.ceil(max / 3)) continue;
    per.set(of, (per.get(of) ?? 0) + 1);
    const { tf: _, len: __, around: ___, note: ____, archived: _archived, ...p } = c;
    out.push({ ...p, id: `P${out.length + 1}` });
  }
  return out;
}

export const AskLibraryOutput = z.strictObject({
  found: z.boolean(),
  answer: z.string().min(1),
  citations: z.array(z.strictObject({ passage: z.string(), quote: z.string().min(1) })),
});

/** `quote` is the exact Markdown at start..end (for the jump); `text` is how it reads. */
/** `from` and `ref` as a passage's: a quote from his own note, placed in that note (`start`, `end`), not in the source. */
export interface Citation { n: number; item: string; title: string; heading: string; quote: string; text: string; start: number; end: number; from?: Passage["from"]; ref?: string }
/** A web page the tutor's search found, cited like a passage: `quote` is words the search returned from it. */
export interface WebCitation { n: number; url: string; title: string; site: string; quote: string; text: string }

/** The citation of a quote the run's check found in passage `p`: its exact Markdown and where it sits in the source. */
export function passageCitation(p: Passage, q: string, n: number): Citation {
  const at = locate(p.text, q)!;
  const quote = p.text.slice(at.start, at.end);
  return { n, item: p.item, title: p.title, heading: p.heading, quote, text: plainText(quote), start: p.start + at.start, end: p.start + at.end, ...(p.from ? { from: p.from } : {}), ...(p.ref ? { ref: p.ref } : {}) };
}

/** Markdown as it reads: a link's text without its URL, no emphasis or code marks, no footnote marks. */
export const plainText = (md: string) =>
  md.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\[\^\d+\]/g, "").replace(/(\*\*|__|\*|`)/g, "").replace(/\s+/g, " ").trim();
/** A quote that isn't in `text` word for word, moved to the sentence there that says it (D291): the one
 *  holding the most of the quote's words, at least three of them and 60%, counting only words of four letters or
 *  more (and numbers): "it is the … that" is in every sentence. Null when no sentence does (a made-up quote, or
 *  one stitched from two places). */
export function nearestSentence(text: string, quote: string): string | null {
  const words = (s: string) => new Set(wordsOf(plainText(s)).filter((w) => w.length > 3 || /\d/.test(w)));
  const want = words(quote);
  let best: string | null = null;
  let top = 0;
  // A sentence ends at . ! ? before a space, or at a line's end: "2.5" and "ore.app" are inside one.
  for (const part of text.split(/(?<=[.!?])\s+|\n+/)) {
    const sentence = part.trim();
    const has = words(sentence);
    const shared = [...want].filter((w) => has.has(w)).length;
    if (shared >= 3 && shared / want.size >= 0.6 && shared > top) (best = sentence), (top = shared);
  }
  return best;
}

export interface AskTurn { question: string; answer: string }

export const NOT_FOUND = "Nothing in your library mentions that.";

/** One question to the whole library. `earlier` is the conversation so far, for follow-ups. Each
 *  citation's quote is placed in its source's doc.md (start, end), so the reader can jump to it. */
export async function askLibrary(lib: Library, question: string, earlier: AskTurn[] = []) {
  const q = question.trim();
  if (!q) throw new Error("question is empty");
  const recent = earlier.slice(-3);
  const passages = retrieve(lib, [...recent.map((t) => t.question), q].join(" "));
  if (!passages.length) return { question: q, found: false, answer: NOT_FOUND, citations: [] as Citation[], ai: null, usage: null as Usage | null };
  const byId = new Map(passages.map((p) => [p.id, p]));
  const { data, ai, usage } = await runAgent(lib, {
    prompt: "ask-library",
    cwd: lib.root,
    schema: AskLibraryOutput,
    input: { question: q, earlier: recent, passages: passages.map(given) },
    check: (d) => {
      if (!d.found) return d.citations.length ? "citations must be empty when found is false" : null;
      if (!d.citations.length) return "an answer needs at least one citation";
      for (const c of d.citations) {
        const p = byId.get(c.passage);
        if (!p) return `no passage ${c.passage}; cite one of ${passages.map((x) => x.id).join(", ")}`;
        if (!locate(p.text, c.quote)) return `the quote "${c.quote}" is not in ${c.passage}: copy its exact words`;
      }
      const top = Math.max(0, ...[...d.answer.matchAll(/\[(\d+)\]/g)].map((m) => +m[1]!));
      return top > d.citations.length ? `marker [${top}] has no citation` : null;
    },
  });
  const citations: Citation[] = data.found
    ? data.citations.map((c, i) => passageCitation(byId.get(c.passage)!, c.quote, i + 1))
    : [];
  return { question: q, found: data.found, answer: data.answer, citations, ai, usage };
}
