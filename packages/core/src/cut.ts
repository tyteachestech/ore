import { hasMark } from "./marks.ts";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { quoteSelector } from "./anchoring.ts";
import { annotationRevs, readAnnotations, reviseAnnotation, type Annotation } from "./annotations.ts";
import { stringifyFrontmatter } from "./frontmatter.ts";
import { latestRevs, sha256, writeAtomic } from "./fsutil.ts";
import { ulid } from "./ids.ts";
import { VIDEO_END } from "./ingest/page.ts";
import { findItem, readItemDir, type Item, type ItemMeta } from "./items.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";

/** One Markdown block of a body: a paragraph, a heading, one list item (with its indented lines),
 *  a table, a code fence, an image line. `end` takes the blank lines after it, so cutting a run of
 *  blocks leaves the spacing around it as it was. */
export interface Block {
  start: number;
  end: number;
  /** Heading level (1 to 6), 0 for any other block. */
  level: number;
}

const LIST = /^\s{0,3}([-*+]|\d+[.)])\s/;
const FENCE = /^\s{0,3}(```|~~~)/;
const HEADING = /^\s{0,3}(#{1,6})\s/;

export function blocks(body: string): Block[] {
  const lines: { start: number; text: string }[] = [];
  for (let at = 0; at < body.length; ) {
    const nl = body.indexOf("\n", at);
    const end = nl < 0 ? body.length : nl + 1;
    lines.push({ start: at, text: body.slice(at, nl < 0 ? end : nl) });
    at = end;
  }
  const out: Block[] = [];
  let cur: Block | null = null;
  let fence: string | null = null;
  let gap = false;
  const close = (at: number) => {
    if (cur) out.push({ ...cur, end: at });
    cur = null;
  };
  for (const l of lines) {
    const blank = !l.text.trim();
    if (fence) {
      if (l.text.trimStart().startsWith(fence)) fence = null;
      continue;
    }
    if (blank) {
      gap = true; // blank lines belong to the block before them (closed at the next block's start)
      continue;
    }
    const f = FENCE.exec(l.text);
    const h = HEADING.exec(l.text);
    // A new block starts at a fence, a heading, a list item, after a heading, or after a blank line.
    const starts = f || h || LIST.test(l.text) || !cur || cur.level > 0 || gap || l.text === VIDEO_END;
    gap = false;
    if (starts) {
      close(l.start);
      cur = { start: l.start, end: l.start, level: h ? h[1]!.length : 0 };
      if (f) fence = f[1]!;
    }
  }
  close(body.length);
  return out;
}

/** The span a cut of `[start, end)` removes: every block it touches, or with `section` the heading
 *  at `start` and everything under it up to the next heading of the same or a higher level. */
export function cutSpan(body: string, start: number, end: number, section = false): { start: number; end: number; section: boolean } {
  const all = blocks(body);
  const touched = all.filter((b) => b.start < Math.max(end, start + 1) && b.end > start);
  if (!touched.length) throw new Error("Nothing to remove there.");
  const first = touched[0]!;
  let last = touched[touched.length - 1]!;
  const isSection = section && first.level > 0;
  if (isSection) {
    const next = all.find((b) => b.start > first.start && b.level > 0 && b.level <= first.level);
    last = next ? all[all.indexOf(next) - 1]! : all[all.length - 1]!;
  }
  let s = first.start;
  let e = last.end;
  // At the very end there is no block after to keep the spacing: take the blank lines before instead,
  // so the body still ends with one newline.
  if (e >= body.length && s > 0) s = Math.min(s, body.slice(0, s).trimEnd().length + 1);
  return { start: s, end: e, section: isSection };
}

export interface Cut {
  /** Names this cut for `restoreCut`. */
  id: string;
  item: string;
  /** Where the removed text was, in the body as it was. */
  at: number;
  text: string;
  section: boolean;
  /** The text just before and after it when it was cut, to find its place again for Undo after the
   *  source changed above it (absent in older records). */
  before?: string;
  after?: string;
  /** Highlights inside the removed text, as they were; removed with it (their cards stay). */
  removed: Annotation[];
  /** Questions kept open inside the cut, whose positions still refer to the removed text. */
  retained?: Annotation[];
}

const stashDir = (lib: Library, item: string) => join(lib.root, ".ore", "cuts", item);

/** Removes junk from a source's text (a site's table of contents, a footer, a misparsed bit): the
 *  blocks `[start, end)` touches, or the section under the heading at `start`. Highlights after it
 *  shift by exactly the removed length, ones inside it are removed (their cards stay; questions stay,
 *  as on Reimport). The video transcript part of a page can't be cut: its words carry the timings.
 *  The original file (source.*) is untouched, so Reimport brings the full text back. */
export async function cutText(lib: Library, ref: string, start: number, end: number, opts: { section?: boolean } = {}): Promise<Cut> {
  const dir = findItem(lib, ref).dir;
  // Read under the lock: a rename or another cut that finished while this waited is kept.
  return withLock(paths.lock(lib), () => {
    const item = readItemDir(dir);
    if (item.meta.type === "youtube") throw new Error("A video's transcript can't be cut: its words are timed to the video.");
    const body = item.body;
    if (start < 0 || end > body.length || end < start) throw new Error("That text is not in this source any more. Reopen it and try again.");
    const video = body.indexOf(VIDEO_END);
    const span = cutSpan(body, start, end, opts.section);
    if (video >= 0 && span.start < video + VIDEO_END.length) throw new Error("The video transcript can't be cut: its words are timed to the video. Cut the page text below it.");
    const cut = { id: ulid(), item: item.meta.id, at: span.start, text: body.slice(span.start, span.end), section: span.section };
    if (!cut.text.trim()) throw new Error("Nothing to remove there.");
    return apply(lib, item, cut);
  });
}

const CONTEXT = 40;

/** Cuts `cut.text` at `cut.at`, writes its record for Undo and Redo, and returns it with the highlights
 *  it took. Called under the lock with the source as it is then. */
function apply(lib: Library, item: Item, c: Omit<Cut, "removed" | "before" | "after">): Cut {
  const body = item.body;
  const end = c.at + c.text.length;
  const cut: Cut = { ...c, before: body.slice(Math.max(0, c.at - CONTEXT), c.at), after: body.slice(end, end + CONTEXT), removed: [], retained: [] };
  const next = body.slice(0, cut.at) + body.slice(end);
  const len = cut.text.length;
  const later: [Annotation, Parameters<typeof reviseAnnotation>[2]][] = [];
  for (const a of readAnnotations(item)) {
    // A question whose passage is already cut still refers to the old body.
    if (hasMark(a, "question") && body.slice(a.start, a.end) !== a.exact) continue;
    if (a.end <= cut.at) continue;
    if (a.start >= end) later.push([a, quoteSelector(next, a.start - len, a.end - len)]);
    else if (!hasMark(a, "question")) {
      cut.removed.push(a);
      later.push([a, { status: "deleted" }]);
    } else cut.retained!.push(a);
  }
  // The record first: text whose way back can't be written stays.
  mkdirSync(stashDir(lib, item.meta.id), { recursive: true });
  writeAtomic(join(stashDir(lib, item.meta.id), `${cut.id}.json`), JSON.stringify(cut));
  for (const [a, patch] of later) reviseAnnotation(item, a, patch);
  writeAtomic(item.docPath, stringifyFrontmatter({ ...item.meta, text_sha256: sha256(next) }, next));
  return cut;
}

/** A section at the end of a source's body (an episode's page text, D215), added, taken out and put
 *  back under the library lock, each time from the source as it is then, so two at once or a cut
 *  landing meanwhile is never overwritten. It is recorded as a cut, found again as the body's end
 *  (a cut above it moves it), and `mark` keeps the frontmatter in step: the record's id while the
 *  text is in, undefined once it is out. */
type Mark = (meta: ItemMeta, id: string | undefined) => ItemMeta;

/** Adds `make(item)` (which may refuse, seeing the source as it is under the lock) at the body's end. */
export async function appendText(lib: Library, ref: string, make: (item: Item) => string, mark: Mark): Promise<Cut> {
  const dir = findItem(lib, ref).dir;
  return withLock(paths.lock(lib), () => {
    const item = readItemDir(dir);
    const text = make(item);
    const cut: Cut = { id: ulid(), item: item.meta.id, at: item.body.length, text, section: false, removed: [] };
    write(lib, item, cut, item.body + text, mark(item.meta, cut.id));
    return cut;
  });
}

/** Takes an added end section out again (Undo): its highlights go with it, kept for `putEnd`. */
export async function takeEnd(lib: Library, ref: string, id: string, mark: Mark): Promise<Cut> {
  const dir = findItem(lib, ref).dir;
  return withLock(paths.lock(lib), () => {
    const item = readItemDir(dir);
    const was = readCut(lib, item, id);
    if (!item.body.endsWith(was.text)) throw new Error("That text changed since, so it can’t be taken out in one step.");
    const cut: Cut = { ...was, at: item.body.length - was.text.length, removed: [] };
    const next = item.body.slice(0, cut.at);
    for (const a of readAnnotations(item))
      if (a.end > cut.at && !hasMark(a, "question")) {
        cut.removed.push(a);
        reviseAnnotation(item, a, { status: "deleted" });
      }
    write(lib, item, cut, next, mark(item.meta, undefined));
    return cut;
  });
}

/** Puts an end section back at the body's end (Redo), its highlights with it. */
export async function putEnd(lib: Library, ref: string, id: string, mark: Mark): Promise<Item> {
  const dir = findItem(lib, ref).dir;
  return withLock(paths.lock(lib), () => {
    const item = readItemDir(dir);
    const was = readCut(lib, item, id);
    if (item.body.endsWith(was.text)) throw new Error("That text is already back.");
    const shift = item.body.length - was.at;
    const next = item.body + was.text;
    const now = new Map(latestRevs(annotationRevs(item.dir)).map((a) => [a.id, a]));
    for (const r of was.removed) {
      const c = now.get(r.id);
      if (c?.status === "deleted") reviseAnnotation(item, c, { status: r.status, ...quoteSelector(next, r.start + shift, r.end + shift) });
    }
    write(lib, item, { ...was, at: item.body.length, removed: [] }, next, mark(item.meta, was.id));
    return readItemDir(dir);
  });
}

/** Records text already at the body's end (a Reimport adding the page text again) for `takeEnd`; its id. */
export function recordEnd(lib: Library, item: string, at: number, text: string): string {
  const cut: Cut = { id: ulid(), item, at, text, section: false, removed: [] };
  mkdirSync(stashDir(lib, item), { recursive: true });
  writeAtomic(join(stashDir(lib, item), `${cut.id}.json`), JSON.stringify(cut));
  return cut.id;
}

/** Writes the body and its record; called under the lock. */
function write(lib: Library, item: Item, cut: Cut, next: string, meta: ItemMeta) {
  writeAtomic(item.docPath, stringifyFrontmatter({ ...meta, text_sha256: sha256(next) }, next));
  mkdirSync(stashDir(lib, item.meta.id), { recursive: true });
  writeAtomic(join(stashDir(lib, item.meta.id), `${cut.id}.json`), JSON.stringify(cut));
}

const readCut = (lib: Library, item: Item, id: string): Cut => {
  const file = join(stashDir(lib, item.meta.id), `${id}.json`);
  if (!existsSync(file)) throw new Error("There is no removed text with that id.");
  return JSON.parse(readFileSync(file, "utf8")) as Cut;
};

/** Takes the same text out again after `restoreCut` (Redo). */
export async function redoCut(lib: Library, ref: string, cutId: string): Promise<Cut> {
  const dir = findItem(lib, ref).dir;
  return withLock(paths.lock(lib), () => {
    const item = readItemDir(dir);
    const { removed: _, before: _b, after: _a, ...cut } = readCut(lib, item, cutId);
    if (item.body.slice(cut.at, cut.at + cut.text.length) !== cut.text) throw new Error("The text changed since; that part can't be removed again.");
    return apply(lib, item, cut);
  });
}

/** Where a cut's text goes back in `body`: where it was if the text around it is still there, else
 *  the one place the text around it (both sides, else either) now is; null if that is gone or not
 *  one place, so Undo never puts it back at a stale position, mid-word. */
function placeBack(body: string, cut: Cut): number | null {
  const { at, before = "", after = "" } = cut;
  if (at <= body.length && body.slice(at - before.length, at) === before && body.slice(at, at + after.length) === after) return at;
  if (!before && !after) return null;
  for (const [ctx, off] of [[before + after, before.length], [after, 0], [before, before.length]] as const) {
    if (!ctx) continue;
    const i = body.indexOf(ctx);
    if (i >= 0 && body.indexOf(ctx, i + 1) < 0) return i + off;
  }
  return null;
}

/** Puts a cut's text back where it was, its highlights with it, and shifts the ones after it back. */
export async function restoreCut(lib: Library, ref: string, cutId: string): Promise<Item> {
  const dir = findItem(lib, ref).dir;
  await withLock(paths.lock(lib), () => {
    const item = readItemDir(dir);
    const cut = readCut(lib, item, cutId);
    const body = item.body;
    const len = cut.text.length;
    const { before = "", after = "" } = cut;
    // The gap it left still stands: it goes there, whatever repeats the same words elsewhere (each lesson's opening).
    const gap = !!before && !!after && placeBack(body, cut) === cut.at && body.slice(cut.at - before.length, cut.at + after.length) === before + after;
    const back = gap ? false : before || after ? body.includes(before + cut.text + after) : body.slice(cut.at, cut.at + len) === cut.text;
    const found = back ? null : placeBack(body, cut);
    // Placed by one side's context only, the text may already sit on the other side of that spot: a restore from
    // the library's history brought it back while this record stayed in .ore (history recovery pass, restore-02).
    const exact = found === cut.at && body.slice(found - before.length, found) === before && body.slice(found, found + after.length) === after;
    const at = found !== null && !exact && (body.slice(found - len, found) === cut.text || body.slice(found, found + len) === cut.text) ? null : found;
    if (at === null) throw new Error("That text is already back, or the source changed since.");
    const next = body.slice(0, at) + cut.text + body.slice(at);
    const moved = at - cut.at;
    const live = readAnnotations(item);
    // Old receipts did not save the questions: recognize their unchanged quote at its old position.
    const retained = cut.retained ?? live.filter((a) => hasMark(a, "question") && a.end > cut.at && a.start < cut.at + len
      && next.slice(a.start + moved, a.end + moved) === a.exact && body.slice(a.start, a.end) !== a.exact);
    const kept = new Map(retained.map((a) => [a.id, a]));
    for (const a of live) {
      const was = kept.get(a.id);
      if (was && a.exact === was.exact && a.start === was.start && a.end === was.end) reviseAnnotation(item, a, quoteSelector(next, was.start + moved, was.end + moved));
      else if (a.start >= at && (!hasMark(a, "question") || body.slice(a.start, a.end) === a.exact))
        reviseAnnotation(item, a, quoteSelector(next, a.start + len, a.end + len));
    }
    const now = new Map(latestRevs(annotationRevs(item.dir)).map((a) => [a.id, a]));
    for (const was of cut.removed) {
      const c = now.get(was.id);
      if (c?.status === "deleted") reviseAnnotation(item, c, { status: was.status, ...quoteSelector(next, was.start + moved, was.end + moved) });
    }
    writeAtomic(item.docPath, stringifyFrontmatter({ ...item.meta, text_sha256: sha256(next) }, next));
    // Put back somewhere new: the record says where, so Redo takes it out from there.
    if (moved) writeAtomic(join(stashDir(lib, item.meta.id), `${cut.id}.json`), JSON.stringify({ ...cut, at, retained: retained.map((a) => ({ ...a, start: a.start + moved, end: a.end + moved })), removed: cut.removed.map((a) => ({ ...a, start: a.start + moved, end: a.end + moved })) }));
  });
  return readItemDir(dir);
}
