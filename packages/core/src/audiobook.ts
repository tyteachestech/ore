import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { sha256, writeAtomic } from "./fsutil.ts";
import { AUDIO_TYPES, canTranscribe, PASTE_STEP, transcribeFile, VIDEO_TYPES } from "./ingest/hear.ts";
import { spokenLanguage } from "./ingest/language.ts";
import { vttWords } from "./ingest/youtube.ts";
import { findItem, sourceFile, type Item } from "./items.ts";
import { type Library } from "./library.ts";
import { passageText } from "./text-map.ts";

// An audiobook's words, as the speech engine heard them, matched to the book's own text, so each word of
// the book gets the time it is spoken (docs/design/audiobook-sync.md). The book's text is never replaced:
// what was heard only lends its times.

/** A word heard at `t` seconds. */
export type Heard = { t: number; w: string };

const WORDY = /[\p{L}\p{N}]/u;
/** A word as both sides can agree on it: "Mansions." and "mansions", "don't" and "dont". */
const key = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Seconds a word may take at a talking pace; a longer gap between two matched words was not read aloud. */
const PACE = 1.2;
/** Words after the last match that still count as read, when the recording ends within as many: more heard there is the narrator's credits. */
const TAIL = 3;

/** Each word of `body` (Markdown, as the page shows it) with the time it is spoken, and the share of the
 *  book's words that were matched to what was heard (`matched`) and of the heard words found in the book (`heard`). Words the narrator skipped take the time of the word
 *  before, so a skipped stretch lights at once; what follows the last word read gets no time. Times never go back. */
export function alignBook(body: string, heard: Heard[]): { words: [number, string][]; matched: number; heard: number } {
  const book = passageText(body).split(/\s+/).filter((w) => WORDY.test(w));
  const bk = book.map(key);
  const hk = heard.map((h) => key(h.w));
  // match[i]: the heard word book word i was matched to, or -1.
  const match = new Int32Array(book.length).fill(-1);
  anchor(bk, hk, 0, bk.length, 0, hk.length, match);

  const times = new Float64Array(book.length).fill(NaN);
  let found = 0;
  for (let i = 0; i < book.length; i++) if (match[i]! >= 0) (times[i] = heard[match[i]!]!.t), found++;
  // Between two matched words: spread evenly when the gap was spoken at a talking pace, else the time before.
  let prev = -1;
  let prevMatched = -1;
  for (let i = 0; i <= book.length; i++) {
    if (i < book.length && Number.isNaN(times[i]!)) continue;
    const from = prev < 0 ? (i < book.length ? times[i]! : 0) : times[prev]!;
    const to = i < book.length ? times[i]! : from;
    const n = i - prev;
    const spoken = prev >= 0 && i < book.length && to - from <= n * PACE;
    for (let j = prev + 1; j < i; j++) times[j] = spoken ? from + ((to - from) * (j - prev)) / n : from;
    if (i < book.length) prevMatched = i;
    prev = i;
  }
  // A last word or two heard wrong ("quay" as "key") still end the reading, when the recording ends with them.
  if (prevMatched >= 0) {
    const at = match[prevMatched]!;
    const spare = heard.length - 1 - at;
    const more = spare <= TAIL ? Math.min(spare, book.length - 1 - prevMatched) : 0;
    for (let k = 1; k <= more; k++) times[prevMatched + k] = heard[at + k]!.t;
    prevMatched += Math.max(0, more);
  }
  // Past the last word read (notes, an index, the next volume) nothing is timed: the page stays where the voice stopped.
  const words: [number, string][] = [];
  let last = 0;
  for (let i = 0; i <= prevMatched; i++) {
    last = Math.max(last, times[i]!);
    words.push([Math.round(last * 100) / 100, book[i]!]);
  }
  return { words, matched: book.length ? found / book.length : 0, heard: heard.length ? found / heard.length : 0 };
}

/** Patience matching: words that occur once in this stretch of the book and once in this stretch of what was
 *  heard pair up; the longest run of pairs in both orders stands, and the gaps between are matched the same way.
 *  Equal words next to a match are taken as well, so common words between two anchors find their place. */
function anchor(b: string[], h: string[], b0: number, b1: number, h0: number, h1: number, match: Int32Array): void {
  // Equal words at both ends of the stretch.
  while (b0 < b1 && h0 < h1 && b[b0] === h[h0]) match[b0++] = h0++;
  while (b0 < b1 && h0 < h1 && b[b1 - 1] === h[h1 - 1]) match[--b1] = --h1;
  if (b0 >= b1 || h0 >= h1) return;
  const pairs = uniquePairs(b, h, b0, b1, h0, h1);
  if (!pairs.length) return;
  const run = longestRun(pairs);
  let pb = b0;
  let ph = h0;
  for (const [i, j] of run) {
    anchor(b, h, pb, i, ph, j, match);
    match[i] = j;
    pb = i + 1;
    ph = j + 1;
  }
  anchor(b, h, pb, b1, ph, h1, match);
}

/** Words found once in each stretch, as [book index, heard index], in book order. */
function uniquePairs(b: string[], h: string[], b0: number, b1: number, h0: number, h1: number): [number, number][] {
  const inBook = new Map<string, number>();
  for (let i = b0; i < b1; i++) if (b[i]) inBook.set(b[i]!, inBook.has(b[i]!) ? -1 : i);
  const inHeard = new Map<string, number>();
  for (let j = h0; j < h1; j++) if (h[j] && inBook.has(h[j]!)) inHeard.set(h[j]!, inHeard.has(h[j]!) ? -1 : j);
  const pairs: [number, number][] = [];
  for (const [w, j] of inHeard) {
    const i = inBook.get(w)!;
    if (i >= 0 && j >= 0) pairs.push([i, j]);
  }
  return pairs.sort((x, y) => x[0] - y[0]);
}

/** The longest run of pairs whose heard indexes rise as the book's do (patience sorting, n log n). */
function longestRun(pairs: [number, number][]): [number, number][] {
  const tails: number[] = [];
  const back = new Int32Array(pairs.length);
  for (let k = 0; k < pairs.length; k++) {
    const j = pairs[k]![1];
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pairs[tails[mid]!]![1] < j) lo = mid + 1;
      else hi = mid;
    }
    back[k] = lo > 0 ? tails[lo - 1]! : -1;
    tails[lo] = k;
  }
  const run: [number, number][] = [];
  for (let k = tails.length ? tails[tails.length - 1]! : -1; k >= 0; k = back[k]!) run.push(pairs[k]!);
  return run.reverse();
}

/** Recordings a source can carry: what the Mac transcribes, and an audiobook's own .m4b. */
export const AUDIOBOOK_TYPES = ["m4b", ...AUDIO_TYPES];
/** Below this share of what was heard found in the text, the recording reads something else. */
const READS_IT = 0.5;

/** One file of a source's audiobook and what the speech engine heard in it. A book in one file has one part
 *  (`audiobook.m4b`, `audiobook.vtt`); a book in many keeps each as it came (`audiobook-01.mp3`, `audiobook-01.vtt`, …). */
type Part = { file: string; vtt: string };

/** A source's audiobook, when it has one: its parts in order. */
export function audiobookOf(item: Item): Part[] | null {
  const parts = readdirSync(item.dir)
    .filter((f) => /^audiobook(-\d+)?\.[^.]+$/.test(f) && AUDIOBOOK_TYPES.includes(extname(f).slice(1)))
    .sort()
    .map((f) => ({ file: join(item.dir, f), vtt: join(item.dir, f.slice(0, -extname(f).length) + ".vtt") }));
  return parts.length && parts.every((p) => existsSync(p.vtt)) ? parts : null;
}

/** What was heard in every part, on one timeline: a part starts where the one before stops speaking, a breath
 *  later. Not the files' own lengths, which only a player can read: a part's closing music runs past its place
 *  on this line, and the player holds the clock there until the next part starts (`useAudio`). */
function timeline(vtts: string[]): { heard: Heard[]; at: number[]; length: number } {
  const heard: Heard[] = [];
  const at: number[] = [];
  let from = 0;
  for (const vtt of vtts) {
    at.push(from);
    const words = vttWords(vtt);
    for (const w of words) heard.push({ t: from + w.t, w: w.w });
    from = Math.ceil(from + (words.at(-1)?.t ?? 0) + BREATH);
  }
  return { heard, at, length: from };
}
/** Seconds a part is given after its last word starts: the word itself and a pause. */
const BREATH = 2;

/** The matcher's version: a change to how words are matched makes every kept match stale. */
const MATCHER = 2;

/** A book's audio as the Reader plays it: `file` is where it starts; a book in many files also has each part's
 *  place on the one timeline its words are timed on, and that timeline's length. */
export type BookAudio = { file: string; words: [number, string][]; book: true; parts?: { file: string; at: number }[]; length?: number };

/** The audiobook's words on the book's text: each word of the source with the time it is spoken. Matched from
 *  the kept files; with `lib`, the match is kept in the disposable index until the text or what was heard
 *  changes (a long book takes a fifth of a second to match, and the Reader reads a source again after every change). */
export function audiobookWords(item: Item, lib?: Library): BookAudio | null {
  const parts = audiobookOf(item);
  if (!parts) return null;
  const vtts = parts.map((p) => readFileSync(p.vtt, "utf8"));
  const key = sha256([MATCHER, item.body, ...vtts].join("\n"));
  const kept = lib && join(lib.root, ".index", "audiobooks", `${item.meta.id}.json`);
  const file = parts[0]!.file;
  type Kept = { key: string; words: [number, string][]; at: number[]; length: number };
  const answer = (k: Omit<Kept, "key">): BookAudio => ({ file, words: k.words, book: true, ...(parts.length > 1 && { parts: parts.map((p, i) => ({ file: p.file, at: k.at[i]! })), length: k.length }) });
  try {
    const was = kept && existsSync(kept) ? (JSON.parse(readFileSync(kept, "utf8")) as Kept) : null;
    if (was?.key === key) return answer(was);
  } catch {}
  const { heard, at, length } = timeline(vtts);
  const words = alignBook(item.body, heard).words;
  try {
    if (kept) writeAtomic(kept, JSON.stringify({ key, words, at, length } satisfies Kept));
  } catch {}
  return answer({ words, at, length });
}

/** Where a source's audiobook waits after it is taken away, so Undo can put it back: out of the library's own
 *  files (`.ore` is not synced or committed), one per source, the newest taking the place of the one before. */
const removedDir = (lib: Library, id: string) => join(lib.root, ".ore", "audiobooks", id);
const ours = (dir: string) => readdirSync(dir).filter((f) => /^audiobook(-\d+)?\./.test(f));

/** The sound files an audiobook is given as, in reading order: one file, several, or folders of them ("Book - 02.mp3"
 *  before "Book - 10.mp3"; a cover, a cue sheet and the book's PDF beside them are passed over). */
function recordings(from: string | string[]): string[] {
  const sound = (f: string) => AUDIOBOOK_TYPES.includes(extname(f).slice(1).toLowerCase());
  const given = [from].flat();
  for (const f of given) if (!existsSync(f)) throw new Error(`No file at ${f}.`);
  const files = given.flatMap((f) => {
    if (!statSync(f).isDirectory()) return [f];
    const inside = readdirSync(f).filter((n) => !n.startsWith(".") && sound(n) && statSync(join(f, n)).isFile());
    if (!inside.length) throw new Error(`There are no sound files in ${basename(f)}. An audiobook is m4b, m4a, mp3, wav, aac, aiff or flac files; give the folder that holds them.`);
    return inside.map((n) => join(f, n));
  });
  if (!files.every(sound)) throw new Error("An audiobook is sound files: m4b, m4a, mp3, wav, aac, aiff or flac. Audible’s own .aax files are locked and can’t be read.");
  const order = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  // By the whole path: discs in folders of their own read disc by disc. A file given twice is one part.
  return [...new Set(files.map((f) => resolve(f)))].sort(order.compare);
}

/** Attaches a recording of a source being read aloud (an audiobook of its EPUB), in one file or many: the Mac
 *  hears each, the heard words are checked against the text (a recording of something else is refused), and the
 *  files and what was heard are kept beside the source. Replaces the audiobook it had. A part already heard is
 *  not heard again when a later one fails or he stops: a ten-hour book is an hour's listening. */
export async function attachAudiobook(lib: Library, ref: string, from: string | string[], onProgress?: (done: number, label?: string) => void): Promise<{ id: string; title: string; matched: number; heard: number; parts: number }> {
  const item = findItem(lib, ref);
  const files = recordings(from);
  const own = sourceFile(item);
  if (item.meta.type === "youtube" || item.meta.video || item.meta.owed?.length || (own && [...AUDIO_TYPES, ...VIDEO_TYPES].includes(extname(own).slice(1).toLowerCase()))) throw new Error(`${item.meta.title} already has its own recording.`);
  if (item.meta.preview) throw new Error(`Keep ${item.meta.title} first: a preview has no text to read along with yet.`);
  if (!canTranscribe()) throw new Error("Matching an audiobook to its text needs a Mac on macOS 26 or later. Add it there, and it plays here once it has synced.");
  // The words heard are matched to the book's words, which Chinese, Japanese and Thai don't set apart: said now, not
  // after an hour of listening.
  const unspaced = item.body.match(/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}]/gu)?.length ?? 0;
  if (unspaced > (item.body.match(/\p{L}/gu)?.length ?? 0) / 2) throw new Error(`Ore can’t yet match a recording to ${item.meta.title}: its language is written without spaces between words. Add the recording as its own source instead, and it comes in with a timed transcript.`);
  const language = spokenLanguage(item.body);
  const hearing = join(lib.root, ".index", "audiobooks", "hearing");
  const vtts: string[] = [];
  for (const [i, file] of files.entries()) {
    const s = statSync(file);
    // What was heard in another language is not this book's.
    const kept = join(hearing, `${sha256([file, s.size, s.mtimeMs, ...(language ? [language] : [])].join("\n"))}.vtt`);
    if (files.length > 1 && existsSync(kept)) {
      vtts.push(readFileSync(kept, "utf8"));
      continue;
    }
    const vtt = await transcribeFile(file, (done, label) => onProgress?.((i + done) / files.length, label), language).catch((e: Error) => {
      throw new Error(e.message.replace(PASTE_STEP, ""));
    });
    if (files.length > 1) writeAtomic(kept, vtt);
    vtts.push(vtt);
  }
  // Of what was heard, how much is this text: the narrator's intro and credits aside, nearly all of it.
  const { words, matched, heard: share } = alignBook(item.body, timeline(vtts).heard);
  if (share < READS_IT || !words.length)
    throw new Error(`That recording doesn’t read this text: only ${Math.round(share * 100)}% of it is in ${item.meta.title}. Check that it is the same book and edition (an abridged or translated recording won’t match).`);
  // The new copy is whole before the old one leaves: a full disk or a stop mid-copy keeps what he had, and a
  // recording it already keeps can be among the files given.
  const name = (i: number) => (files.length > 1 ? `audiobook-${String(i + 1).padStart(Math.max(2, String(files.length).length), "0")}` : "audiobook");
  const coming = files.map((f, i) => ({ part: join(item.dir, `incoming-${name(i)}.${extname(f).slice(1).toLowerCase()}.part`), to: `${name(i)}.${extname(f).slice(1).toLowerCase()}` }));
  try {
    for (const [i, c] of coming.entries()) copyFileSync(files[i]!, c.part);
    const had = removeAudiobook(lib, item.meta.id);
    try {
      for (const c of coming) renameSync(c.part, join(item.dir, c.to));
      for (const [i, vtt] of vtts.entries()) writeAtomic(join(item.dir, `${name(i)}.vtt`), vtt);
    } catch (e) {
      // Half a book in place is no book: what came in goes, and the one he had comes back.
      for (const f of ours(item.dir)) rmSync(join(item.dir, f), { force: true });
      if (had) restoreAudiobook(lib, item.meta.id);
      throw e;
    }
  } finally {
    for (const c of coming) rmSync(c.part, { force: true });
  }
  rmSync(hearing, { recursive: true, force: true });
  return { id: item.meta.id, title: item.meta.title, matched, heard: share, parts: files.length };
}

/** Takes a source's audiobook away: the recording and what was heard. Its text, highlights and exercises stay.
 *  It waits outside the library's files until the next one is taken away, for `restoreAudiobook`. */
export function removeAudiobook(lib: Library, ref: string): boolean {
  const item = findItem(lib, ref);
  const files = ours(item.dir);
  if (!files.length) return false;
  const to = removedDir(lib, item.meta.id);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  for (const f of files) renameSync(join(item.dir, f), join(to, f));
  return true;
}

/** Puts back the audiobook last taken from a source, unless it has one again. */
export function restoreAudiobook(lib: Library, ref: string): boolean {
  const item = findItem(lib, ref);
  const from = removedDir(lib, item.meta.id);
  if (!existsSync(from) || ours(item.dir).length) return false;
  const files = ours(from);
  for (const f of files) renameSync(join(from, f), join(item.dir, f));
  rmSync(from, { recursive: true, force: true });
  return files.length > 0;
}
