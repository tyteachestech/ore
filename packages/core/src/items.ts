import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { z } from "zod";
import { catalogStamp, lastListing } from "./catalog-cache.ts";
import { parseFrontmatter, stringifyFrontmatter } from "./frontmatter.ts";
import { redoVersion, saveAutomaticUpdate, saveKeptPost } from "./feed-undo.ts";
import { errorLine, fileStamp, localStat, readLog, requireLocal, sha256, subdirs, writeAtomic } from "./fsutil.ts";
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

/** How many words a text holds: what a list says is left to read of a source. */
/** Runs of non-space, as `s.split(/\s+/).filter(Boolean).length` counts them, without building the words: every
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
function localItem(dir: string): Item | undefined {
  if (localStat(join(dir, "doc.md"))) return readItemDir(dir);
}

function ownersInLog(dir: string) {
  const ids = new Set<string>();
  try {
    for (const a of readLog<{ item: string }>(join(dir, "annotations.jsonl"))) if (isUlid(a.item)) ids.add(a.item);
  } catch { /* The whole folder or its logs may be unavailable. */ }
  return ids;
}

// Finder appends a suffix to the original folder name, including its source ID.
const withoutCopySuffix = (dir: string) => dir.replace(/ (?:copy(?: \d+)?|\d+)$/i, "");

/** Account for the same unavailable originals in the list, Reader and edits.
 *  An unavailable folder's own log takes precedence over the last listing. A
 *  cached path for the readable candidate alone cannot rule out a duplicate. */
export function unavailableOriginals<T>(lib: Library, blocked: ReadonlyMap<string, T>, { folders, listed } = lastListing(lib)) {
  const root = paths.items(lib);
  const missing = [...blocked].map(([dir, reason]) => {
    const isYearFolder = dirname(dir) === root;
    const ids = isYearFolder ? new Set<string>() : ownersInLog(dir);
    if (isYearFolder) {
      for (const [folder, { id }] of folders) if (dirname(folder) === dir) ids.add(id);
    } else {
      const last = folders.get(dir)?.id;
      if (!ids.size && last) ids.add(last);
    }
    let offline = false;
    if (!isYearFolder && !ids.size) {
      try { offline = !localStat(join(dir, "doc.md")); } catch { offline = true; }
    }
    return { dir, reason, isYearFolder, ids, offline, folderMissing: offline && !existsSync(dir), base: withoutCopySuffix(dir) };
  });
  return (item: Pick<Item, "dir" | "meta">, writing = false): T | undefined => {
    const { id, captured_at, title } = item.meta;
    const captureYear = /^(\d{4})-/.exec(captured_at)?.[1];
    const base = withoutCopySuffix(item.dir);
    for (const problem of missing) {
      const { dir, reason, ids } = problem;
      if (problem.base === item.dir && listed.get(id) !== dir) continue;
      // The same log can occur in two copies. A listing that saw *both*
      // identifies which one was displayed. A new path with a matching log
      // still needs checking, even if we listed the readable copy before.
      if (ids.has(id)) {
        if (listed.get(id) === item.dir && (problem.isYearFolder || folders.get(dir)?.id === id)) continue;
        return reason;
      }
      if (problem.isYearFolder) {
        if (captureYear ? captureYear === basename(dir) : dir < dirname(item.dir)) return reason;
        continue;
      }
      if (ids.size) continue; // A different chapter, even if the names look like copies.
      if (base === dir) return reason;
      // A broken duplicate with this suffix alone cannot displace the
      // document at its capture path. An unidentified offline folder in
      // the capture year could still be the renamed original, though.
      if (ID_END.test(problem.base)) {
        if (problem.base.endsWith("-" + id) && (writing || !captureYear || item.dir !== captureDir(lib, captureYear, title, id))) return reason;
      } else if (problem.offline && (captureYear ? captureYear === basename(dirname(dir)) : dirname(dir) <= dirname(item.dir))) {
        // A lone placeholder inside an unrelated folder doesn't challenge a
        // normal capture. A missing folder may hide the original's log too.
        if (problem.folderMissing || !item.dir.endsWith("-" + id)) return reason;
      }
    }
  };
}

// Accepts a full id or a unique prefix/suffix of one.
export function findItem(lib: Library, ref: string, opts: {
  readOnly?: boolean;
  /** A highlight log also identifies a candidate even if Finder put another ID on its folder. */
  logDir?: string;
} = {}): Item {
  const key = ref.toUpperCase();
  const exact = isUlid(key);
  const matchesId = (id: string) => exact ? id === key : id.startsWith(key) || id.endsWith(key);
  const matches = (dir: string) => matchesId(dir.slice(-26));
  const blocked = new Map<string, unknown>();
  const folders = itemFolders(lib, (error, dir) => {
    if (!exact && !ID_END.test(dir)) throw error;
    blocked.set(dir, error);
  });
  const candidates = [...folders, ...blocked.keys()].filter(matches).sort();
  const found: Item[] = [];
  let damaged: unknown;
  for (const dir of candidates) {
    // A folder suffix is a hint. Check the document ID even for a single
    // match, and never substitute a copy for a downloading original.
    if (blocked.has(dir)) continue;
    try {
      const path = join(dir, "doc.md");
      if (!(candidates.length > 1 ? localStat(path) : existsSync(path))) {
        if (existsSync(join(dir, ".doc.md.icloud"))) blocked.set(dir, new Error(sourceWaiting(dir)));
        continue;
      }
      const item = readItemDir(dir);
      if (!matchesId(item.meta.id)) continue;
      found.push(item);
    } catch (e) {
      const reason = sourceReadError(dir, e);
      damaged ??= reason;
      blocked.set(dir, reason);
    }
  }
  // Even an exact suffix can be a copy of a renamed, offloaded original.
  // Once we have a candidate, only open other local books with evidence
  // they belong to this ID. A placeholder still needs checking either way.
  const named = exact && found.length > 0;
  let previous: ReturnType<typeof lastListing> | undefined;
  for (const dir of folders) {
    if (ID_END.test(dir) && (dir !== opts.logDir || matches(dir))) continue;
    try {
      if (exact && dir !== opts.logDir) {
        if (!localStat(join(dir, "doc.md"))) continue;
        previous ??= lastListing(lib);
        const known = previous.folders.get(dir);
        if (known?.id !== key) {
          // A directory can be reused. Trust a different ID only while the
          // document and every device's highlight log are unchanged.
          if (known?.stamp && catalogStamp(dir, readdirSync(dir)) === known.stamp) continue;
          if (named && !ownersInLog(dir).has(key)) continue;
        }
      }
      const item = readItemDir(dir);
      if (matchesId(item.meta.id)) found.push(item);
    } catch (e) {
      const reason = sourceReadError(dir, e);
      if ((reason as { code?: string } | null)?.code !== "ENOENT") blocked.set(dir, reason);
    }
  }
  // A partial ID is unique only after every possible match has been checked.
  if (!exact && blocked.size) throw blocked.values().next().value;
  const hits = oncePerId(found);
  if (hits.length > 1) throw new Error(`"${ref}" matches ${hits.length} items; use more of the id`);
  if (hits.length === 1) {
    const item = hits[0]!;
    if (blocked.size) {
      const problem = unavailableOriginals(lib, blocked, previous)(item, !opts.readOnly);
      if (problem) throw problem;
    }
    return item;
  }
  if (damaged) throw damaged;
  if (blocked.size) throw blocked.values().next().value;
  throw new Error(`no item matches "${ref}"`);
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

/** One item per id: a copy Finder or iCloud made ("… 2", "… copy") lists once, as the folder ending in
 *  the id; `ore doctor` names the copy. */
export const oncePerId = <T extends Pick<Item, "meta" | "dir">>(items: T[]): T[] => {
  const best = new Map<string, T>();
  for (const i of items) {
    const had = best.get(i.meta.id);
    if (!had || (!had.dir.endsWith(i.meta.id) && i.dir.endsWith(i.meta.id))) best.set(i.meta.id, i);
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
  const blocked = new Map<string, unknown>();
  const items: Item[] = [];
  const unrelated = (dir: string) => needed && ID_END.test(dir) && !needed.has(dir.slice(-26));
  const unavailable = (error: unknown, path: string) => {
    if (unrelated(path)) return;
    if (!needed) throw error;
    blocked.set(path, error);
  };
  for (const dir of itemFolders(lib, unavailable)) {
    if (unrelated(dir)) continue;
    try {
      const item = localItem(dir);
      if (item && !item.meta.preview && (!needed || needed.has(item.meta.id))) items.push(item);
    } catch (e) { unavailable(e, dir); }
  }
  const found = oncePerId(items);
  // A Finder copy can carry the right id while the preferred folder is still away.
  if (blocked.size) {
    if (!needed || found.length !== needed.size) throw blocked.values().next().value;
    const unavailable = unavailableOriginals(lib, blocked);
    for (const item of found) {
      const problem = unavailable(item, true);
      if (problem) throw problem;
    }
  }
  return found;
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
