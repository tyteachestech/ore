import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { z } from "zod";
import { validRevision, type Annotation } from "./annotations.ts";
import { catalogStamp, hasListedLogs, keepsListedFile, lastListing, versionOf, type ListedFolder } from "./catalog-cache.ts";
import { parseFrontmatter, stringifyFrontmatter } from "./frontmatter.ts";
import { redoVersion, saveAutomaticUpdate, saveKeptPost } from "./feed-undo.ts";
import { errorLine, fileStamp, localStat, logFiles, readJsonl, requireLocal, revisionKey, sha256, subdirs, waitingForHighlights, writeAtomic } from "./fsutil.ts";
import { isUlid, nowIso, slugify, ulid } from "./ids.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";
import { madeThisRun } from "./cancel.ts";
import { keepOriginalView } from "./original-view.ts";

export const ItemType = z.enum(["article", "pdf", "youtube", "markdown", "snippet", "epub"]);
export type ItemType = z.infer<typeof ItemType>;
export const ItemStatus = z.enum(["inbox", "reading", "done"]);
export type ItemStatus = z.infer<typeof ItemStatus>;

export const AiStamp = z.object({ vendor: z.string(), model: z.string(), prompt_version: z.string() });
export type AiStamp = z.infer<typeof AiStamp>;

// A sentence of doc.md that supports a key point, anchored like a highlight (D56).
export const Evidence = z.object({ exact: z.string(), prefix: z.string(), suffix: z.string(), start: z.number().int(), end: z.number().int() });
export type Evidence = z.infer<typeof Evidence>;
export const KeyPoint = z.object({ text: z.string(), evidence: z.array(Evidence) });
export type KeyPoint = z.infer<typeof KeyPoint>;
// Which key points his `after` answer covered: marked by AI, flipped by him (`edited`) (D56).
export const PrequestionCheck = z.object({ covered: z.array(z.boolean()), ai: AiStamp, edited: z.boolean().optional() });

// D18: Tyler's attempt before reading and closed-book answer at finish. Unscored. The quiz (D52 to
// D56) adds his confidence in `after` (1 guess, 2 think so, 3 sure), the key points and the check.
export const Prequestion = z.object({
  q: z.string(),
  before: z.string().optional(),
  after: z.string().optional(),
  confidence: z.number().int().min(1).max(3).optional(),
  points: z.array(KeyPoint).optional(),
  points_ai: AiStamp.optional(),
  check: PrequestionCheck.optional(),
  // Not part of this finish (D100): its answer lies past where he stopped, or he asked to leave it out.
  skipped: z.enum(["past", "left_out"]).optional(),
  /** The exercise that already asked its idea when he finished: it gets none of its own. */
  asked_by: z.string().optional(),
  asked_hash: z.string().optional(), // its question at the time, without copying another source's words
  asked_ai: AiStamp.optional(),
});
export type Prequestion = z.infer<typeof Prequestion>;
export const RecallFeedback = z.object({
  feedback: z.string(),
  questions: z.array(z.object({ n: z.number().int().positive(), feedback: z.string() })),
  missed: z.array(z.string()),
  section_lines: z.string().nullable().optional(), // one line on his section lines (D32); null when he wrote none
  ai: AiStamp,
});
export type RecallFeedback = z.infer<typeof RecallFeedback>;
// Free recall at finish. text/at are absent when feedback covered only after-answers.
export const Recall = z.object({ text: z.string().optional(), at: z.string().optional(), feedback: RecallFeedback.optional() });
export type Recall = z.infer<typeof Recall>;
// EPUB per-chapter closed-book recall (D18); n is the number in the `<!-- chapter N -->` marker.
export const ChapterRecallFeedback = RecallFeedback.omit({ questions: true });
export const ChapterRecall = z.object({ n: z.number().int().positive(), text: z.string(), at: z.string(), feedback: ChapterRecallFeedback.optional() });
export type ChapterRecall = z.infer<typeof ChapterRecall>;

// A skill the enrich step proposes when none of Tyler's skills is the obvious home (D25).
export const SuggestedSkill = z.object({ name: z.string(), hook: z.string().optional() });

// An open question this source may answer (D75): matched by enrich with the passage that answers it
// (`quote`, anchored, at `start`), or added for it from Begin research (no quote).
export const QuestionMatch = z.object({ question: z.string(), quote: z.string().optional(), start: z.number().int().nonnegative().optional() });
export type QuestionMatch = z.infer<typeof QuestionMatch>;

// A lesson of a course (a Claude Academy course, a YouTube playlist): every lesson is its own source,
// grouped by `id`, listed by `part` (1-based). `title` and `url` are the course's.
export const CourseRef = z.object({ id: z.string(), title: z.string(), part: z.number().int().positive(), url: z.string().optional() });
export type CourseRef = z.infer<typeof CourseRef>;

export const ItemMetaSchema = z.object({
  id: z.string(),
  type: ItemType,
  title: z.string(),
  url: z.string().optional(),
  // A page that plays a video (D92): the video's link; its transcript is `transcript.vtt` beside the source.
  video: z.string().optional(),
  // An episode's own page text, added below its transcript (D215): the id of its record, while it is in.
  page_added: z.string().optional(),
  author: z.string().optional(),
  published: z.string().optional(),
  // A PDF's tables or formulas that read as lines of text until the page reader reads them (D125).
  structure: z.array(z.enum(["tables", "formulas"])).optional(),
  // What a device with no tools couldn't bring in (a video's transcript, D227): a device that has them
  // reads the source again and fills it (`fillOwed`). `owed_error`: why that failed; Reimport tries again.
  owed: z.array(z.enum(["transcript"])).optional(),
  owed_error: z.string().optional(),
  captured_at: z.string(),
  source_app: z.string().optional(),
  // A chat he had with an AI, brought in from its shared page (D339): he has read it, since he was in
  // it, so nothing is asked before it and the tutor carries on from where it stops.
  chat: z.enum(["claude"]).optional(),
  text_sha256: z.string(),
  status: ItemStatus,
  finished_at: z.string().optional(),
  archived_at: z.string().optional(), // archived: hidden from lists and search, files and cards kept
  pinned_at: z.string().optional(), // pinned: listed first, under Pinned, wherever the source is listed
  opened_at: z.string().optional(), // last opened in the reader: To read lists the last touched first (D110)
  // A post opened from Feed, hidden from the library. Closing drops an untouched
  // preview unless a recent Undo still needs it for Redo (closePost).
  preview: z.string().optional(),
  course: CourseRef.optional(),
  skills: z.array(z.string()).default([]),
  // How much this source matters, when he set it himself (P1 Focus, P2 Normal, P3 Light): it wins over its
  // skills' importance for the source's exercises. Unset, they follow the skills (`cardPriority`).
  priority: z.enum(["P1", "P2", "P3"]).optional(),
  suggested_skill: SuggestedSkill.optional(),
  topics: z.array(z.string()).default([]),
  prequestions: z.array(Prequestion).optional(),
  recall: Recall.optional(),
  chapter_recalls: z.array(ChapterRecall).optional(),
  question_matches: z.array(QuestionMatch).optional(),
  // A finish partway (D100): `reached` is the body offset he got to (the furthest point read or played);
  // `leave_out` what he asked the finish to leave out, and the AI that judged it against the prequestions.
  reached: z.number().int().nonnegative().optional(),
  leave_out: z.object({ text: z.string(), ai: AiStamp.optional() }).optional(),
  // D118: plain highlights the finish plan has weighed, carded or not, so it never weighs them again.
  planned: z.array(z.string()).optional(),
  notes_drafted: z.string().optional(), // sha256 of notes.md text the last enrich drafted from
  enriched_at: z.string().optional(),
  ai: AiStamp.optional(),
});
export type ItemMeta = z.infer<typeof ItemMetaSchema>;

/** Reads frontmatter as ItemMetaSchema but keeps keys Ore doesn't know (one he wrote by hand), so every
 *  write that spreads `item.meta` puts them back as they were. A key Ore removes is one it knows. */
const LooseItemMeta = z.looseObject(ItemMetaSchema.shape);
export const parseItemMeta = (data: unknown): ItemMeta => LooseItemMeta.parse(data);

export interface Item {
  meta: ItemMeta;
  body: string;
  dir: string;
  docPath: string;
}

export interface NewItem {
  /** The shared descriptor supplies one identity, time and folder even if the page title changes. */
  capture?: Pick<import("./inbox.ts").QueuedLink, "id" | "added" | "file" | "url">;
  type: ItemType;
  title: string;
  body: string;
  url?: string;
  video?: string;
  /** The video's captions (WebVTT), for a page that plays one (D92). */
  transcript?: string;
  /** An episode's own web page (D215), kept as `page.html` beside its audio: its text is one click away. */
  page?: string;
  author?: string;
  published?: string;
  source_app?: string;
  chat?: "claude";
  skills?: string[];
  course?: CourseRef;
  /** The original: its bytes, or (`file`) a file too big to read into memory, a video, copied in as it is. */
  source?: { ext: string; data: string | Uint8Array } | { ext: string; file: string };
  /** Offline viewing copy of a saved HTML page; never replaces its original bytes. */
  originalView?: import("./original-view.ts").OriginalView;
  /** Images the body shows, saved beside it as `assets/<name>` (D96). */
  assets?: Asset[];
  /** Opened from the Feed, not kept yet. */
  preview?: boolean;
  structure?: ("tables" | "formulas")[];
  owed?: "transcript"[];
  /** Its own picture's address (an episode's artwork), saved as the thumbnail; never kept in the meta. */
  picture?: string;
  /** An owed episode's audio address, to play from until the file is kept; noted beside it, never in the meta. */
  listen?: string;
  /** A PDF read again without its saved layout, which was of another file: layout.json goes. */
  staleLayout?: true;
}

export type Asset = { name: string; data: Uint8Array };

/** How many words a text holds (what a list says is left to read of a source): runs of non-space, as `s.split(/\s+/).filter(Boolean).length` counts them, without building the words: every
 *  list read counts every source, and the split was half of `ore ls` at 1,900 sources (F932). */
export function wordCount(s: string): number {
  let n = 0, inWord = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const space = c <= 32 ? c === 32 || (c >= 9 && c <= 13) : c >= 0xa0 && (c === 0xa0 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff);
    if (!space && !inWord) n++;
    inWord = !space;
  }
  return n;
}

/** What "min left" counts of a source: its words without what lies folded in the Reader (a book's front and back matter, its
 *  notes), and, where a list of references ends it, how far down those references begin (0 to 1). A paper eight minutes from its
 *  end said 50 min left (F2555). Only a list that looks like one counts, so a guide with a chapter called References has none. */
export function readLength(body: string): { words: number; ends?: number } {
  const front = body.indexOf("\n<!-- end of front matter -->\n"), back = body.indexOf("\n<!-- back matter -->\n");
  let text = front < 0 && back < 0 ? body : body.slice(front < 0 ? 0 : front + 31, back < 0 ? undefined : back);
  if (text.includes("\n[^")) text = text.replace(/^\[\^[^\]\n]+\]:.*(?:\n(?:[ \t]+\S.*|(?=\n[ \t]+\S)))*/gm, "");
  const words = wordCount(text);
  let at = -1;
  for (const name of ["References", "REFERENCES", "Bibliography", "BIBLIOGRAPHY", "Works Cited", "Works cited", "Literature Cited", "Literature cited"]) at = Math.max(at, text.lastIndexOf(` ${name}\n`));
  const line = at < 0 ? 0 : text.lastIndexOf("\n", at) + 1;
  if (at < 0 || line < text.length * 0.3 || !/^#{1,4} (?:[\dA-Z]+\.? )?$/.test(text.slice(line, at + 1))) return { words };
  const entries = text.slice(text.indexOf("\n", at + 1)).split("\n").filter((l) => l.trim()).slice(0, 12);
  if (entries.length < 3 || entries.filter((l) => /(?:^|\D)(?:1[89]|20)\d\d(?:\D|$)/.test(l)).length < entries.length * 0.6) return { words };
  // A book's chapter after another's references is reading; an appendix after a paper's is not.
  const after = /^#{1,3} (?!appendi|supplement|[A-Z]\.?(?:\d|\s)|acknowledg|notes|footnotes|about|author|funding)/im.exec(text.slice(at + 5))?.index;
  if (after !== undefined && text.length - at - after > text.length * 0.15) return { words };
  return { words, ends: Number((wordCount(text.slice(0, line)) / words).toFixed(3)) };
}

/** A title as one line: a PDF's metadata or a pasted rename can carry line breaks and runs of spaces. */
const oneLine = (title: string) => title.replace(/\s+/g, " ").trim();
const captureDir = (lib: Library, year: string, name: string, id: string) =>
  join(paths.items(lib), year, `${slugify(name)}-${id}`);

/** `already`, asked under the write lock, finds a source that is this one (its link, its text) saved while this
 *  one was read: that one comes back instead, and nothing is written (F572).
 *  A new source can bring back an archived skill under the same lock. If publishing
 *  fails, restore that skill before another edit can land. */
export async function createItem(
  lib: Library, input: NewItem, already?: () => Item | undefined, publish: (save: () => void) => void = (save) => save(),
): Promise<Item & { already?: true }> {
  // Line ends as every read sees them (Windows and old-Mac files too), so offsets and the hash hold.
  const body = input.body.replace(/\r\n?/g, "\n");
  const title = oneLine(input.title) || "Untitled";
  const shared = input.capture && isUlid(input.capture.id) && Number.isFinite(Date.parse(input.capture.added)) ? input.capture : undefined;
  const id = shared?.id ?? ulid();
  const now = shared ? new Date(shared.added) : new Date();
  const name = shared ? shared.file ? basename(shared.file) : new URL(shared.url).hostname : title;
  const dir = captureDir(lib, String(now.getUTCFullYear()), name, id);
  const meta: ItemMeta = {
    id,
    type: input.type,
    title,
    url: input.url,
    video: input.video,
    author: input.author || undefined,
    published: input.published || undefined,
    structure: input.structure,
    owed: input.owed,
    captured_at: nowIso(now),
    source_app: input.source_app,
    chat: input.chat,
    text_sha256: sha256(body),
    status: "inbox",
    skills: input.skills ?? [],
    topics: [],
    course: input.course,
    preview: input.preview ? nowIso(now) : undefined,
  };
  const docPath = join(dir, "doc.md");
  let had: Item | undefined;
  await withLock(paths.lock(lib), () => {
    had = already?.();
    if (had) return;
    // A descriptor copied into the inbox cannot claim a different source's folder or id.
    if (shared && itemFolders(lib).some((d) => d.endsWith("-" + id))) {
      throw new Error("Another source is using this share’s ID. Check the inbox and try again.");
    }
    // A share retries with this exact id. A partial source would block it forever.
    // Assemble it outside sync, then publish the entire folder in one rename.
    const write = (to: string) => {
      if (input.source) writeSource(to, input.source);
      if (input.transcript) writeAtomic(join(to, "transcript.vtt"), input.transcript);
      if (input.page) writeAtomic(join(to, "page.html"), input.page);
      if (input.originalView) keepOriginalView(to, input.originalView);
      for (const a of input.assets ?? []) writeAtomic(join(to, "assets", a.name), a.data);
      writeAtomic(join(to, "doc.md"), stringifyFrontmatter(meta, body));
    };
    if (!shared) {
      madeThisRun(dir);
      return publish(() => write(dir));
    }
    const stage = mkdtempSync(join(lib.root, ".ore", "share-"));
    try {
      write(stage);
      mkdirSync(dirname(dir), { recursive: true });
      publish(() => renameSync(stage, dir));
    } catch (e) {
      rmSync(stage, { recursive: true, force: true });
      throw e;
    }
    madeThisRun(dir);
  });
  return had ? { ...had, already: true } : { meta, body, dir, docPath };
}

/** A source's original as `source.<ext>`: written, or copied in whole (a clone on the Mac's APFS), never half there. */
export function writeSource(dir: string, source: NonNullable<NewItem["source"]>) {
  const to = join(dir, `source.${source.ext}`);
  if ("data" in source) return writeAtomic(to, source.data);
  mkdirSync(dir, { recursive: true });
  copyFileSync(source.file, `${to}.part`, constants.COPYFILE_FICLONE);
  renameSync(`${to}.part`, to);
}

/** Each doc.md as last parsed, kept while the file is the same one (its time, size and, on disk, change time and inode: a save
 *  replaces the file). One command reads every source several times over (the lists, the index, the queue), and
 *  the iPhone runs every command in one process, where parsing 1,900 sources' frontmatter again was most of each
 *  command's wait (F931). The meta is shared between reads: change a copy (`{ ...meta }`), never it; under
 *  `bun test` it is frozen, so a change in place fails there.
 *  A file parsed within a clock tick of its last write keeps its text too, and is checked against it until it is
 *  older: a coarse clock (FAT's 2 s, a network volume) stamps a quick second edit of the same length in the
 *  same file exactly as the first (F1212). Git trusts its index the same way ("racy git"). A volume
 *  whose clock is more than 3 s behind this one's still looks settled at once: not covered. */
const parsed = new Map<string, { stamp: string; meta: ItemMeta; body: string; text?: string }>();
const TICK_MS = 3000;
const frozen = <T>(v: T): T => {
  if (v && typeof v === "object" && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const x of Object.values(v)) frozen(x);
  }
  return v;
};

export function readItemDir(dir: string): Item {
  const docPath = join(dir, "doc.md");
  const s = statSync(docPath);
  const stamp = fileStamp(s);
  let hit = parsed.get(docPath);
  const settled = Math.abs(Date.now() - s.mtimeMs) >= TICK_MS;
  const text = hit?.stamp === stamp && hit.text === undefined ? undefined : readFileSync(docPath, "utf8");
  if (text !== undefined && text !== hit?.text) {
    try {
      const { data, body } = parseFrontmatter(text);
      const meta = parseItemMeta(data);
      hit = { stamp, meta: process.env.NODE_ENV === "test" ? frozen(meta) : meta, body, text: settled ? undefined : text };
    } catch (e) {
      throw new Error(`This source’s doc.md can’t be read (${errorLine(e)}). Fix the lines between the --- lines at the top of ${basename(dir)}/doc.md`, { cause: e });
    }
    parsed.set(docPath, hit);
  } else if (hit) Object.assign(hit, { stamp, text: settled ? undefined : hit.text });
  return { meta: hit!.meta, body: hit!.body, dir, docPath };
}

/** Reads each file, leaving out one that won't parse (a hand edit, a sync conflict) instead of failing
 *  the whole list; `ore doctor` names it. */
export const readable = <T>(paths: string[], read: (p: string) => T): T[] =>
  paths.flatMap((p) => {
    try {
      return [read(p)];
    } catch {
      return [];
    }
  });

// The original kept at capture (source.pdf, source.epub, source.html, …), if any.
export function sourceFile(item: Item): string | undefined {
  const name = readdirSync(item.dir).find((f) => f.startsWith("source."));
  return name && join(item.dir, name);
}

/** Candidate folders only: a lookup filters their names before probing doc.md.
 *  A list or an exact lookup can report a blocked year and still read its neighbors.
 *  A partial id or a write needing every item must wait for the whole list. */
export function itemFolders(lib: Library, blocked?: (error: unknown, dir: string) => void): string[] {
  const root = paths.items(lib);
  const waiting = blocked && ((path: string) => blocked(new Error(sourceWaiting(path)), path));
  const folders = (dir: string) => {
    try { return subdirs(dir, waiting); }
    catch (e) {
      if (!blocked || (e as { code?: string } | null)?.code !== "EBUSY") throw e;
      blocked(e, dir);
      return [];
    }
  };
  return folders(root)
    .flatMap((y) => folders(join(root, y)).map((d) => join(root, y, d)))
    .sort();
}

export function itemDirs(lib: Library): string[] {
  return itemFolders(lib).filter((d) => existsSync(join(d, "doc.md")));
}

// A duplicate may be readable while the original is unavailable. Verify
// every candidate before choosing the same winner as the source list.
function localItem(dir: string, readOnly = false): Item | undefined {
  if (localStat(join(dir, "doc.md"), readOnly)) return readItemDir(dir);
}

// A placeholder on the Mac and an unreadable device file on the phone
// both mean the readable revisions are only part of the history.
function sourceHistory(dir: string) {
  const log: Annotation[] = [];
  let pending: unknown;
  try {
    const names = readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name);
    if (names.some(waitingForHighlights)) pending = new Error(sourceWaiting(dir));
    for (const file of logFiles(join(dir, "annotations.jsonl"), names)) {
      try {
        for (const row of readJsonl<Annotation>(file)) {
          if (typeof row.item === "string" && isUlid(row.item)) log.push(row);
        }
      } catch (error) { pending ??= error; }
    }
  } catch (error) { pending = error; }
  return { log, pending };
}

function completeLog(dir: string) {
  const { log, pending } = sourceHistory(dir);
  if (pending) throw pending;
  return log;
}

// A damaged record can still point us to a missing original. Only a
// revision the highlight reader accepts can prove that work is here.
const validLog = (dir: string) => completeLog(dir).filter(validRevision);

// A document or one device's file can remain unchanged while another
// device's latest question or plan disappears. Check append-only history
// so a later edit or deletion can still account for the listed revision.
function includesListedRevisions(log: Annotation[], listed: ListedFolder) {
  const versions = new Set(log.filter(a => a.item === listed.id).map(versionOf));
  return listed.revisions.every(mark => versions.has(versionOf(mark)));
}

function includesListedWork(dir: string, log: Annotation[], listed: ListedFolder) {
  return (!listed.checkLogs || hasListedLogs(dir, listed.stamp)) && includesListedRevisions(log, listed);
}

// A matching source ID can occur in multiple folders. Before changing
// anything, the selected folder must contain each copy's work, including
// edits to other marks that a cut or a reimport would re-anchor.
function includesHistory(item: Pick<Item, "dir" | "meta">, log: Annotation[], other: Annotation[], missing: ListedFolder[] = []) {
  const { id } = item.meta;
  // One device's log or a whole year can disappear between listings.
  // Check each affected folder even when some older lines still exist.
  for (const folder of missing) {
    if (folder.id !== id) continue;
    // The first ID is only a hint. A truncated hint cannot identify a
    // missing highlight. Still compare every listed question and plan.
    if (folder.firstHighlight && isUlid(folder.firstHighlight) && !log.some(a => a.item === id && a.id === folder.firstHighlight)) return false;
    if (!includesListedWork(item.dir, log, folder)) return false;
  }
  if (!other.length) return true;
  const own = new Set(log.map(revisionKey));
  // The other folder's raw records identified the owner. Compare only
  // revisions accepted by the highlight reader, just as in the local log.
  return other.every(a => a.item !== id || !validRevision(a) || own.has(revisionKey(a)));
}

function resolvedCopies(items: Item[], readOnly = false, pending?: Item[]): Item[] {
  return oncePerId(items, (item, copy) => {
    if (pending?.includes(item)) throw new Error(sourceWaiting(item.dir));
    // A pending log on either side can still change the choice. Once
    // both are readable, only writes need to prove a shared history.
    const log = completeLog(copy.dir);
    if (readOnly) completeLog(item.dir);
    else if (!includesHistory(item, validLog(item.dir), log))
      throw new Error("A copy of this source has different highlights. Check the two folders in Finder.");
  });
}

// Finder appends a suffix to the original folder name, including its source ID.
const withoutCopySuffix = (dir: string) => dir.replace(/ (?:copy(?: \d+)?|\d+)$/i, "");

const captureYearOf = (meta: ItemMeta) => /^(\d{4})-/.exec(meta.captured_at)?.[1];

// Is this a plausible capture location? Use only against an unidentified
// placeholder, never to override an ID in a document or a current log.
function atCapturePath(lib: Library, { dir, meta }: Pick<Item, "dir" | "meta">, prior?: ListedFolder, verified = false): "named" | "retained" | false {
  const year = captureYearOf(meta);
  if (!year || dirname(dir) !== join(paths.items(lib), year) || !dir.endsWith("-" + meta.id)) return false;
  const named = (name: string) => dir === captureDir(lib, year, name, meta.id);
  if (named(meta.title) || (prior && named(prior.title))) return "named";
  if (meta.url) {
    try { if (named(new URL(meta.url).hostname)) return "named"; } catch { /* An edited URL need not parse. */ }
  }
  // A shared file uses the filename, not the title inside it. Its retained
  // extension either ends the slug or is cut off by the same slug limit.
  const source = readdirSync(dir, { withFileTypes: true }).find(e => e.isFile() && e.name.startsWith("source."));
  if (source) {
    const slug = basename(dir).slice(0, -meta.id.length - 1);
    const ext = source.name.slice("source.".length).toLowerCase();
    return ext && (slug.endsWith("-" + ext) || named(slug + "." + ext)) ? "named" : "retained";
  }
  // After a retitle the local history can also tie the document to its folder.
  // Another device can keep a known question or plan after the first
  // highlight's log disappears. Both the earlier and current IDs must match.
  const known = new Set([prior?.firstHighlight]);
  if (prior) for (const mark of prior.revisions) known.add(mark.id);
  if (verified && prior) return [...known].some(id => id && isUlid(id)) ? "retained" : false;
  if (sourceHistory(dir).log.some(a => a.item === meta.id && isUlid(a.id) && (!prior || known.has(a.id)) && validRevision(a))) return "retained";
  return false;
}

/** Account for the same unavailable originals in the list, Reader and edits.
 *  An unavailable folder's own log takes precedence over the last listing. A
 *  cached path for the readable candidate alone cannot rule out a duplicate. */
export function unavailableOriginals<T>(lib: Library, blocked: ReadonlyMap<string, T>, { folders, selected } = lastListing(lib)) {
  const root = paths.items(lib);
  const missing = [...blocked].map(([dir, reason]) => {
    const isYearFolder = dirname(dir) === root;
    const history = isYearFolder ? undefined : sourceHistory(dir);
    const log = history?.log ?? [];
    const ids = new Set(log.map(a => a.item));
    const prior: ListedFolder[] = [];
    if (isYearFolder) {
      for (const [folder, row] of folders) if (dirname(folder) === dir) prior.push(row);
    } else {
      const last = folders.get(dir);
      if (last) prior.push(last);
    }
    if (!ids.size) for (const row of prior) ids.add(row.id);
    let offline = false;
    if (!isYearFolder && !log.length) {
      try { offline = !localStat(join(dir, "doc.md")); } catch { offline = true; }
    }
    const notes = !isYearFolder && !log.length && existsSync(join(dir, "notes.md"));
    const folderMissing = offline && !existsSync(dir);
    const pending = !folderMissing && !!history?.pending;
    return { dir, reason, isYearFolder, ids, log, prior, notes, offline, folderMissing, pending, base: withoutCopySuffix(dir) };
  });
  // The walk reports a missing folder before a missing document. Prefer
  // the source we can identify, then an ID in its name, then an unknown.
  type Problem = (typeof missing)[number];
  const owners = new Map<string, Problem[]>();
  for (const problem of missing) for (const id of problem.ids) {
    const known = owners.get(id) ?? [];
    const prior = selected.get(id)?.dir;
    if (prior === problem.dir || (prior && dirname(prior) === problem.dir)) known.unshift(problem);
    else known.push(problem);
    owners.set(id, known);
  }
  const unknown = missing.filter(p => !p.log.length);
  function forId(id: string): T | undefined {
    // With no readable match the folder may have been reused, even under
    // another ID. Only a current log can positively identify another owner.
    return (owners.get(id)?.[0] ?? unknown.find(p => p.base.endsWith("-" + id)) ?? unknown[0])?.reason;
  }
  function forItem(item: Pick<Item, "dir" | "meta">, mode: "read" | "write" | "unchanged" = "read"): T | undefined {
    const { id } = item.meta;
    const winner = selected.get(id);
    const listedHere = winner?.dir === item.dir && winner.available;
    const captureYear = captureYearOf(item.meta);
    const known = folders.get(item.dir);
    const prior = listedHere ? known : undefined;
    // Only the list can reuse a row whose document and every log just
    // matched. An edit or Reader lookup must check the files for itself.
    const verified = mode === "unchanged";
    let log: Annotation[] | undefined, checked: boolean | undefined;
    const local = () => log ??= validLog(item.dir);
    // The folder's own listed revisions matter even when a second folder
    // was selected. A later edit only adds to this history.
    const current = () => checked ??= verified || known?.id !== id || (!known.checkLogs && !known.revisions.length)
      || includesListedWork(item.dir, local(), known);
    let confirmed: ReturnType<typeof atCapturePath> | undefined;
    const atCapture = () => confirmed ??= (current() || (known?.checkLogs === "copy" && includesListedRevisions(local(), known)))
      && atCapturePath(lib, item, prior, verified);
    // A chapter number alone does not establish a copy. Finder may
    // append a number to an ID, or the word “copy” to any name.
    const finderCopy = (p: Problem) => p.base === item.dir && winner?.dir !== p.dir
      && (ID_END.test(item.dir) || / copy(?: \d+)?$/i.test(p.dir));
    for (const problem of owners.get(id) ?? []) {
      // A copied log identifies the source but not which folder to use.
      // Even for a known duplicate, an independent revision means the
      // readable side no longer has the complete history.
      const listedCopy = listedHere && atCapture() && (problem.isYearFolder || folders.get(problem.dir)?.id === id);
      if (!listedCopy && !finderCopy(problem)) return problem.reason;
      if (problem.pending || !current() || !includesHistory(item, local(), problem.log, problem.prior)) return problem.reason;
    }
    const base = withoutCopySuffix(item.dir);
    let fallback: T | undefined;
    for (const problem of unknown) {
      const { dir, reason } = problem;
      if (problem.isYearFolder) {
        if (captureYear ? captureYear === basename(dir) : dir < dirname(item.dir)) fallback ??= reason;
        continue;
      }
      if (problem.ids.has(id)) continue;
      if (finderCopy(problem)) {
        if (problem.pending || !current()) return reason;
        continue;
      }
      // Distinct chapters can differ by just a number. A listed pair
      // needs the local chapter's own current log to corroborate it.
      if (base === dir && / \d+$/.test(item.dir) && listedHere && problem.ids.size && !problem.notes && !problem.pending
        && current() && local().some(a => a.item === id)) continue;
      if (base === dir) return reason;
      // A second matching ID without a readable document is ambiguous
      // for writes. Reader can still show the article at its capture path.
      if (ID_END.test(problem.base)) {
        if (problem.base.endsWith("-" + id) && (problem.pending || mode === "write" || atCapture() !== "named")) return reason;
      } else if (captureYear ? captureYear === basename(dirname(dir)) : dirname(dir) <= dirname(item.dir)) {
        // A previously separate folder need not block a known capture.
        // Check local files too, since either path can be reused.
        if (problem.folderMissing && problem.ids.size && prior?.stamp && atCapture() && (verified || keepsListedFile(item.dir, prior.stamp))) continue;
        // A copied document and log can reproduce every part of a capture.
        // A pending log, like a missing folder, may hide a later revision.
        if (problem.folderMissing || problem.pending || (problem.notes ? atCapture() !== "named" : problem.offline && !atCapture())) fallback ??= reason;
      }
    }
    return fallback;
  }
  return { forItem, forId };
}

function unchanged(dir: string, stamp: string) {
  try { return catalogStamp(dir, readdirSync(dir)) === stamp; }
  catch { return false; }
}

type Lookup = {
  readOnly?: boolean;
  /** A direct read chose one source while both copies were available. */
  onCopies?: () => void;
  /** Skill changes never include Feed previews, even as fallback matches. */
  keptOnly?: boolean;
  /** Every current match, including copies with another ID on the folder. */
  logDirs?: ReadonlySet<string>;
};

// Accepts a full id or a unique prefix/suffix of one.
export function findItem(lib: Library, ref: string, opts: Lookup = {}): Item {
  const key = ref.toUpperCase();
  const hits = selectedItems(lib, new Set([key]), opts, isUlid(key) ? undefined : key);
  if (hits.length > 1) throw new Error(`"${ref}" matches ${hits.length} items; use more of the id`);
  if (!hits.length) throw new Error(`no item matches "${ref}"`);
  return hits[0]!;
}

/** An exact lookup and a filing receipt both need the current document.
 *  A receipt may name several, or one that was deleted since the action. */
function selectedItems(lib: Library, ids: ReadonlySet<string>, opts: Lookup, partial?: string): Item[] {
  const matches = (id: string) => partial === undefined ? ids.has(id) : id.startsWith(partial) || id.endsWith(partial);
  const wanted = (item: Item) => matches(item.meta.id) && !(opts.keptOnly && item.meta.preview);
  const named = (dir: string) => matches(dir.slice(-26));
  const blocked = new Map<string, unknown>();
  const folders = itemFolders(lib, (error, dir) => {
    if (partial !== undefined && !ID_END.test(dir)) throw error;
    blocked.set(dir, error);
  });
  const found: Item[] = [];
  const candidates = folders.filter(named);
  // Finder may have supplied the document before it clears the placeholder.
  // Only an exact read of a single candidate may use it. Keep changes and
  // duplicate selection on fully available files.
  const exactRead = opts.readOnly && partial === undefined;
  const singleRead = exactRead && candidates.length === 1 && ![...blocked.keys()].some(named);
  const pending: Item[] = [];
  for (const dir of candidates) {
    // A folder suffix is a hint. Verify the ID in its document.
    try {
      const item = localItem(dir, exactRead);
      if (!item) continue;
      // Leave the ID missing until the fallback has checked for a renamed
      // original, even one in a folder bearing a different source's ID.
      if (exactRead && existsSync(join(dir, ".doc.md.icloud"))) pending.push(item);
      else if (wanted(item)) found.push(item);
    } catch (e) {
      blocked.set(dir, sourceReadError(dir, e));
    }
  }
  // If an ID has moved, a matching log can locate it even under a
  // different ID. Keep the ordinary lookup off unrelated books.
  const missing = new Set(ids);
  for (const item of found) missing.delete(item.meta.id);
  // A kept source may be in a renamed folder beside the Feed preview.
  const preview = found.some(item => item.meta.preview);
  // Titles change without moving folders. A matching ID in its capture
  // year needs no search through other ID-shaped folders.
  const displaced = found.some(item => basename(dirname(item.dir)) !== captureYearOf(item.meta));
  let previous: ReturnType<typeof lastListing> | undefined;
  let checkNotes: boolean | undefined;
  // Notes alone cannot challenge a named capture. Read the book behind
  // them only if we may have found a displaced copy instead.
  const needsNotes = () => checkNotes ??= found.some(item => {
    const prior = previous?.folders.get(item.dir);
    return atCapturePath(lib, item, prior?.id === item.meta.id ? prior : undefined) !== "named";
  });
  for (const dir of folders) {
    if (named(dir)) continue;
    const otherId = ID_END.test(dir);
    const logMatch = opts.logDirs?.has(dir);
    if (otherId && !logMatch && (partial !== undefined || (!missing.size && !displaced))) continue;
    try {
      if (!localStat(join(dir, "doc.md"))) continue;
      if (partial === undefined && !logMatch) {
        previous ??= lastListing(lib);
        const known = previous.folders.get(dir);
        if (!known || !matches(known.id)) {
          // A directory can be reused. Trust a different ID only while the
          // document and every device's highlight log are unchanged.
          if (known?.stamp && unchanged(dir, known.stamp)) continue;
          const possibleRename = missing.size > 0 || (!otherId && (preview || named(withoutCopySuffix(dir))
            || (existsSync(join(dir, "notes.md")) && needsNotes())));
          if (!possibleRename) {
            const { log, pending } = sourceHistory(dir);
            if (!pending && !log.some(a => matches(a.item))) continue;
          }
        }
      }
      const item = readItemDir(dir);
      if (wanted(item)) found.push(item);
    } catch (e) {
      const reason = sourceReadError(dir, e);
      if ((reason as { code?: string } | null)?.code !== "ENOENT") blocked.set(dir, reason);
    }
  }
  // A partial ID is unique only after every possible match has been checked.
  if (partial !== undefined && blocked.size) throw blocked.values().next().value;
  for (const item of pending) {
    // Two folders can both end in the ID. A readable preview cannot
    // displace a saved source, but its device history still matters.
    const saved = found.some(i => keptOverPreview(i.meta, item.meta));
    if (!singleRead && !saved) blocked.set(item.dir, new Error(sourceWaiting(item.dir)));
    else if (wanted(item)) found.push(item);
  }
  found.sort((a, b) => a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0);
  const hits = resolvedCopies(found, opts.readOnly, pending);
  if (blocked.size) {
    const { forItem, forId } = unavailableOriginals(lib, blocked, previous);
    for (const item of hits) {
      missing.delete(item.meta.id);
      const problem = forItem(item, opts.readOnly ? "read" : "write");
      if (problem) throw problem;
    }
    for (const id of missing) {
      const problem = forId(id);
      if (problem) throw problem;
    }
  }
  if (found.length > 1 && hits.length === 1 && !pending.length) opts.onCopies?.();
  return hits;
}

export const sourceWaiting = (dir: string) => `This source is in iCloud. Download “${basename(dir)}” in Finder, then try again.`;

function sourceReadError(dir: string, cause: unknown) {
  const code = (cause as { code?: string } | null)?.code;
  if (code === "EDEADLK" || code === "EDEADLOCK" || existsSync(join(dir, ".doc.md.icloud")))
    return new Error(sourceWaiting(dir));
  return code === "EACCES" || code === "EPERM" ? new Error(errorLine(cause)) : cause;
}

/** An item's folder, found by its full id without reading its doc.md (a book's runs to megabytes); a copy or a
 *  folder renamed in Finder is looked up as `findItem` does. */
export function findItemDir(lib: Library, id: string): string {
  const suffix = `-${id.toUpperCase()}`;
  let blocked = false;
  const candidates = itemFolders(lib, (_, dir) => {
    if (dir.endsWith(suffix) || !ID_END.test(dir)) blocked = true;
  }).filter((d) => {
    if (!ID_END.test(d)) blocked = true;
    return d.endsWith(suffix);
  });
  if (!blocked && candidates.length === 1 && existsSync(join(candidates[0]!, "doc.md"))) return candidates[0]!;
  return findItem(lib, id).dir;
}

/** A folder named as Ore names it: `<slug>-<26-letter id>`. */
export const ID_END = /-[0-9A-HJKMNP-TV-Z]{26}$/;

/** Finder also puts empty folders under a year. Only ignore those with no
 *  source ID and no work, even hidden work from an interrupted import. */
export function missingDocument(dir: string): boolean {
  if (existsSync(join(dir, "doc.md"))) return false;
  if (isUlid(basename(dir).slice(-26).toUpperCase())) return true;
  return readdirSync(dir, { withFileTypes: true }).some((e) => !e.isFile() || e.name !== ".DS_Store");
}

function keptOverPreview(candidate: ItemMeta, current: ItemMeta) {
  return candidate.id === current.id && !candidate.preview && !!current.preview;
}

/** Prefer a kept source over a preview, then the folder ending in its ID.
 *  Only after that choice can Reader and the list check whether the
 *  selected document is still downloading beside another copy. */
export const oncePerId = <T extends Pick<Item, "meta" | "dir">>(items: T[], checkCopy?: (selected: T, copy: T) => void): T[] => {
  const best = new Map<string, T>();
  for (const i of items) {
    const had = best.get(i.meta.id);
    if (!had || keptOverPreview(i.meta, had.meta) ||
      (!!had.meta.preview === !!i.meta.preview && !had.dir.endsWith(i.meta.id) && i.dir.endsWith(i.meta.id))) best.set(i.meta.id, i);
  }
  if (checkCopy && best.size !== items.length) for (const copy of items) {
    const selected = best.get(copy.meta.id)!;
    if (selected !== copy) checkCopy(selected, copy);
  }
  return items.filter((i) => best.get(i.meta.id) === i);
};

/** Every item, without archived ones unless `archived` (then only archived ones). Feed posts being
 *  previewed are never listed, unless `preview` (then only those). */
export function listItems(lib: Library, opts: { archived?: boolean; preview?: boolean } = {}): Item[] {
  return oncePerId(readable(itemDirs(lib), readItemDir)).filter((i) => !!i.meta.preview === !!opts.preview && (opts.preview || !!i.meta.archived_at === !!opts.archived));
}

/** A change that depends on every source cannot use a partial list. With a receipt,
 *  only its sources matter. Skip real deletions, and allow an unrelated folder
 *  to wait when all the named sources are accounted for. */
export function itemsForChange(lib: Library, needed?: ReadonlySet<string>): Item[] {
  if (needed?.size === 0) return [];
  requireLocal(paths.items(lib));
  if (needed) return selectedItems(lib, needed, { keptOnly: true });
  const items: Item[] = [];
  for (const dir of itemFolders(lib, error => { throw error; })) {
    const item = localItem(dir);
    if (item && !item.meta.preview) items.push(item);
  }
  return resolvedCopies(items);
}

/** Live and archived sources in one read; with `preview`, the Feed's previews too. */
export function allItems(lib: Library, opts: { preview?: boolean } = {}): Item[] {
  return oncePerId(readable(itemDirs(lib), readItemDir)).filter((i) => opts.preview || !i.meta.preview);
}

// Read-modify-write of item frontmatter under the library lock. Body untouched.
export async function updateItemMeta(lib: Library, id: string, patch: (m: ItemMeta) => ItemMeta): Promise<ItemMeta> {
  return changeMeta(lib, id, patch, false);
}

function changeMeta(lib: Library, id: string, patch: (m: ItemMeta) => ItemMeta, opening: boolean): Promise<ItemMeta> {
  return withLock(paths.lock(lib), () => {
    const item = findItem(lib, id);
    // A copy: a patch may change what it is handed in place, and the meta read is shared (`readItemDir`).
    const next = parseItemMeta(patch(structuredClone(item.meta)));
    const saved = stringifyFrontmatter(next, item.body);
    const stampOnly = next.enriched_at !== item.meta.enriched_at && JSON.stringify({ ...next, enriched_at: item.meta.enriched_at }) === JSON.stringify(item.meta);
    if (opening || stampOnly) saveAutomaticUpdate(lib, item, saved);
    else writeAtomic(item.docPath, saved);
    return next;
  });
}

/** Done stamps when it was finished; `finishedAt` puts back the stamp it had, for an Undo of a move out of Done. */
export async function setItemStatus(lib: Library, id: string, status: ItemStatus, finishedAt?: string): Promise<ItemMeta> {
  if (finishedAt !== undefined && status !== "done") throw new Error("a finish date goes only with done");
  if (finishedAt !== undefined && Number.isNaN(Date.parse(finishedAt))) throw new Error(`not a date: ${finishedAt}`);
  return updateItemMeta(lib, id, (m) => ({
    ...m,
    status,
    finished_at: status === "done" ? (finishedAt !== undefined ? new Date(finishedAt).toISOString() : m.status === "done" && m.finished_at ? m.finished_at : nowIso()) : undefined,
  }));
}

/** Opening a source starts it (inbox → reading) and stamps `opened_at`, which orders To read (D110).
 *  Opening it again within OPEN_STAMP_MS leaves the file alone, so flipping between sources doesn't rewrite them. */
export const OPEN_STAMP_MS = 10 * 60 * 1000;
export async function markOpened(lib: Library, id: string, now = new Date()): Promise<ItemMeta> {
  const m = findItem(lib, id).meta;
  if (m.status !== "inbox" && m.opened_at && now.getTime() - Date.parse(m.opened_at) < OPEN_STAMP_MS) return m;
  return changeMeta(lib, id, (x) => ({ ...x, status: x.status === "inbox" ? "reading" : x.status, opened_at: nowIso(now) }), true);
}

/** A previewed Feed post kept as a source: he highlighted or wrote in it. */
export async function keepPreview(lib: Library, id: string): Promise<boolean> {
  return !!(await keepPreviewVersion(lib, id));
}

/** Keep as source also needs the exact document it saved, for Undo. */
export async function keepPreviewVersion(lib: Library, id: string, released?: string) {
  const version = await withLock(paths.lock(lib), () => {
    const item = findItem(lib, id);
    if (!item.meta.preview) return;
    if (released !== undefined && redoVersion(lib, item) !== released) return;
    const meta = parseItemMeta({ ...item.meta, preview: undefined });
    const saved = stringifyFrontmatter(meta, item.body);
    return saveKeptPost(lib, item, saved);
  });
  if (version) await clearLaterAfterKeep(lib);
  return version;
}

export async function clearLaterAfterKeep(lib: Library) {
  // Kept, a post he had put on Later is done with Later at once (D385), not only when he leaves it or
  // the feeds are next checked: deleted before then, it would come back marked. Loaded here, as feeds.ts reads items.
  try { (await import("./feeds.ts")).clearKeptLater(lib); }
  catch { /* Refresh retries cleanup. The save has landed and must still return its Undo. */ }
}

/** Archive hides a source but keeps its files and exercises. The history can only
 *  reverse a change this call made, so check and set the flag under one lock. */
export async function setItemArchived(lib: Library, id: string, archived: boolean) {
  return withLock(paths.lock(lib), () => {
    const item = findItem(lib, id);
    if (!!item.meta.archived_at === archived) return { ...item.meta, changed: false };
    const meta = { ...item.meta, archived_at: archived ? nowIso() : undefined };
    writeAtomic(item.docPath, stringifyFrontmatter(meta, item.body));
    return { ...meta, changed: true };
  });
}

/** Pins a source to the top of every list it is in (Raycast's Pinned); `false` unpins it. Pinned
 *  sources list in `pinned_at` order, so `at` (a time between two others) moves it among them. */
export async function setItemPinned(lib: Library, id: string, pinned: boolean, at?: string): Promise<ItemMeta> {
  if (at !== undefined && (!pinned || !/^\d{4}-\d\d-\d\dT/.test(at) || Number.isNaN(Date.parse(at)))) throw new Error(`pin: --at needs an ISO time like 2026-11-07T08:00:00.000Z, not "${at}"`);
  return updateItemMeta(lib, id, (m) => ({ ...m, pinned_at: pinned ? (at ?? m.pinned_at ?? nowIso()) : undefined }));
}

/** Renames a source; links store ids, so nothing that points at it breaks (D39). */
export async function renameItem(lib: Library, id: string, title: string): Promise<ItemMeta> {
  const t = oneLine(title);
  if (!t) throw new Error("a source needs a title");
  return updateItemMeta(lib, id, (m) => ({ ...m, title: t }));
}

/** Sets how much a source matters by hand (P1 Focus, P2 Normal, P3 Light), over its skills' importance;
 *  empty hands it back to its skills. */
export async function setItemPriority(lib: Library, id: string, priority: string): Promise<ItemMeta> {
  const p = checkPriority(priority);
  return updateItemMeta(lib, id, (m) => ({ ...m, priority: p }));
}

/** A source's own importance as typed ("p1", "P3", ""), or why it can't be one. */
export function checkPriority(priority: string): ItemMeta["priority"] {
  const p = priority.trim().toUpperCase();
  if (p && p !== "P1" && p !== "P2" && p !== "P3") throw new Error('priority must be P1 (Focus), P2 (Normal), P3 (Light) or "" (as its skills)');
  return (p || undefined) as ItemMeta["priority"];
}

/** Sets a source's author by hand (one line); empty clears it. */
export async function setItemAuthor(lib: Library, id: string, author: string): Promise<ItemMeta> {
  const a = oneLine(author) || undefined;
  return updateItemMeta(lib, id, (m) => ({ ...m, author: a }));
}

export const hasAttempts = (m: ItemMeta): boolean => (m.prequestions ?? []).some((p) => p.before !== undefined || p.after !== undefined);

/** Replaces prequestion `n` (1-based) of an item with what `f` returns. */
export async function updatePrequestion(lib: Library, ref: string, n: number, f: (p: Prequestion) => Prequestion) {
  const meta = await updateItemMeta(lib, ref, (m) => {
    const qs = m.prequestions ?? [];
    if (!qs.length) throw new Error(`item ${m.id} has no prequestions (ore enrich ${m.id})`);
    if (!Number.isInteger(n) || n < 1 || n > qs.length) throw new Error(`prequestion ${n} out of range (1-${qs.length})`);
    return { ...m, prequestions: qs.map((p, i) => (i === n - 1 ? f(p) : p)) };
  });
  return { item: meta.id, n, ...meta.prequestions![n - 1]! };
}

// Record one prequestion attempt (n is 1-based). Exactly one of before/after; a confidence only
// with after. A new after answer drops the check of the old one.
export async function setPrequestionAttempt(lib: Library, ref: string, n: number, attempt: { before?: string; after?: string; confidence?: number }) {
  const given = (["before", "after"] as const).filter((k) => attempt[k] !== undefined);
  if (given.length !== 1) throw new Error("give exactly one of --before or --after");
  const key = given[0]!;
  const text = attempt[key]!.trim();
  if (!text) throw new Error(`--${key} is empty (use "no idea" if you have no answer)`);
  const c = attempt.confidence;
  if (c !== undefined && (key !== "after" || !Number.isInteger(c) || c < 1 || c > 3)) throw new Error("--confidence is 1, 2 or 3 and goes with --after");
  return updatePrequestion(lib, ref, n, (p) => {
    if (key === "before") return { ...p, before: text };
    const { check: _old, confidence: _c, ...rest } = p;
    return { ...rest, after: text, ...(c !== undefined ? { confidence: c } : {}), ...(p.after === text && p.check ? { check: p.check } : {}) };
  });
}
