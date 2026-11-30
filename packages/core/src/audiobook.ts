import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { extname, join } from "node:path";
import { sha256, writeAtomic } from "./fsutil.ts";
import { AUDIO_TYPES, canTranscribe, PASTE_STEP, transcribeFile, VIDEO_TYPES } from "./ingest/audio.ts";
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

/** A source's audiobook, when it has one: the recording and what the speech engine heard in it. */
export function audiobookOf(item: Item): { file: string; vtt: string } | null {
  const vtt = join(item.dir, "audiobook.vtt");
  const name = readdirSync(item.dir).find((f) => f.startsWith("audiobook.") && AUDIOBOOK_TYPES.includes(extname(f).slice(1)));
  return name && existsSync(vtt) ? { file: join(item.dir, name), vtt } : null;
}

/** The matcher's version: a change to how words are matched makes every kept match stale. */
const MATCHER = 1;

/** The audiobook's words on the book's text: each word of the source with the time it is spoken. Matched from
 *  the two kept files; with `lib`, the match is kept in the disposable index until the text or what was heard
 *  changes (a long book takes a fifth of a second to match, and the Reader reads a source again after every change). */
export function audiobookWords(item: Item, lib?: Library): { file: string; words: [number, string][]; book: true } | null {
  const book = audiobookOf(item);
  if (!book) return null;
  const heard = readFileSync(book.vtt, "utf8");
  const key = sha256(`${MATCHER}\n${item.body}\n${heard}`);
  const kept = lib && join(lib.root, ".index", "audiobooks", `${item.meta.id}.json`);
  try {
    const was = kept && existsSync(kept) ? (JSON.parse(readFileSync(kept, "utf8")) as { key: string; words: [number, string][] }) : null;
    if (was?.key === key) return { file: book.file, words: was.words, book: true };
  } catch {}
  const words = alignBook(item.body, vttWords(heard)).words;
  try {
    if (kept) writeAtomic(kept, JSON.stringify({ key, words }));
  } catch {}
  return { file: book.file, words, book: true };
}

/** Where a source's audiobook waits after it is taken away, so Undo can put it back: out of the library's own
 *  files (`.ore` is not synced or committed), one per source, the newest taking the place of the one before. */
const removedDir = (lib: Library, id: string) => join(lib.root, ".ore", "audiobooks", id);
const ours = (dir: string) => readdirSync(dir).filter((f) => f.startsWith("audiobook."));

/** Attaches a recording of a source being read aloud (an audiobook of its EPUB): the Mac hears it, the
 *  recording is checked against the text, and both are kept beside the source. A recording already there
 *  is replaced (it waits where a removed one does). `matched` is the share of the text that was read, `heard`
 *  the share of the recording found in it. */
export async function attachAudiobook(lib: Library, ref: string, file: string, onProgress?: (done: number, label?: string) => void): Promise<{ id: string; title: string; matched: number; heard: number }> {
  const item = findItem(lib, ref);
  const ext = extname(file).slice(1).toLowerCase();
  if (!AUDIOBOOK_TYPES.includes(ext)) throw new Error("An audiobook is one sound file: m4b, m4a, mp3, wav, aac, aiff or flac. Audible’s own .aax files are locked and can’t be read.");
  if (!existsSync(file)) throw new Error(`No file at ${file}.`);
  const own = sourceFile(item);
  if (item.meta.type === "youtube" || item.meta.video || item.meta.owed?.length || (own && [...AUDIO_TYPES, ...VIDEO_TYPES].includes(extname(own).slice(1).toLowerCase()))) throw new Error(`${item.meta.title} already has its own recording.`);
  if (item.meta.preview) throw new Error(`Keep ${item.meta.title} first: a preview has no text to read along with yet.`);
  if (!canTranscribe()) throw new Error("Matching an audiobook to its text needs a Mac on macOS 26 or later. Add it there, and it plays here once it has synced.");
  const vtt = await transcribeFile(file, onProgress).catch((e: Error) => {
    throw new Error(e.message.replace(PASTE_STEP, ""));
  });
  // Of what was heard, how much is this text: the narrator's intro and credits aside, nearly all of it.
  const { words, matched, heard: share } = alignBook(item.body, vttWords(vtt));
  if (share < READS_IT || !words.length)
    throw new Error(`That recording doesn’t read this text: only ${Math.round(share * 100)}% of it is in ${item.meta.title}. Check that it is the same book and edition (an abridged or translated recording won’t match).`);
  // The new copy is whole before the old one leaves: a full disk or a stop mid-copy keeps what he had, and the
  // recording it already keeps can be the file given.
  const part = join(item.dir, `incoming-audiobook.${ext}.part`);
  try {
    copyFileSync(file, part);
    removeAudiobook(lib, item.meta.id);
    renameSync(part, join(item.dir, `audiobook.${ext}`));
  } finally {
    rmSync(part, { force: true });
  }
  writeAtomic(join(item.dir, "audiobook.vtt"), vtt);
  return { id: item.meta.id, title: item.meta.title, matched, heard: share };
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
