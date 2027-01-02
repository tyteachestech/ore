import { Database } from "bun:sqlite";
import { existsSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { bumpGeneration, generation, LISTING, realRoot } from "./index-meta.ts";
import { validRevision, type Annotation } from "./annotations.ts";
import type { SourceRow } from "./catalog.ts";
import { fileStamp, logFiles, sha256 } from "./fsutil.ts";
import { oncePerId, parseItemMeta, type Item } from "./items.ts";
import { paths, type Library } from "./library.ts";

// A source's display row, beside its queue columns in the index's `sources` table. No body, review state or
// write goes through it. A new format invalidates just the display rows, leaving search and the review queue alone.
// 8: one table with the queue, keyed by the folder's place in the library, the row's paths relative to its folder.
// 9: a question typed in a highlight's note.
// 10: words left to read, without notes and the list of references.
export const FORMAT = "10";
/** `dir` is the folder as this process spells it; `data` the row as saved, its paths relative (`encode`). */
export type Stored = { dir: string; stamp: string; data: string };

// Include the names themselves: a second device can supply a new highlight log whose
// time is older than the first one's. An atomic save can preserve size and mtime.
export function catalogStamp(dir: string, names: string[]): string {
  const files = [join(dir, "doc.md"), ...logFiles(join(dir, "annotations.jsonl"), names)];
  if (names.includes("notes.md")) files.push(join(dir, "notes.md"));
  return JSON.stringify([names.filter((n) => !n.startsWith(".")).sort(), ...files.map((file) => {
    const s = statSync(file);
    if (!s.isFile()) throw new Error("Expected a regular file.");
    if (file === files[0] && "unavailable" in s && s.unavailable) throw s.unavailable;
    return fileStamp(s);
  })]);
}

/** The document comes first, then the device logs. A source note, when
 *  present, is last and cannot confirm a document or highlight history. */
export function decodeCatalogStamp(stamp: string): { names: string[]; document: string; logs: string[] } | undefined {
  if (!stamp) return;
  try {
    const parts: unknown = JSON.parse(stamp);
    if (!Array.isArray(parts)) return;
    const [names, document, ...logs] = parts;
    if (!Array.isArray(names) || !names.every(n => typeof n === "string")) return;
    if (typeof document !== "string" || !logs.every(s => typeof s === "string")) return;
    if (names.includes("notes.md")) logs.pop();
    return { names, document, logs };
  } catch { return; }
}

/** A damaged earlier list may identify the device files but not the
 *  revision. Don't let an unrelated new log stand in for a missing one. */
export function hasListedLogs(dir: string, stamp: string) {
  const prior = decodeCatalogStamp(stamp);
  if (!prior) return false;
  const path = join(dir, "annotations.jsonl"), current = new Set(logFiles(path));
  return logFiles(path, prior.names).every(file => current.has(file));
}

/** Either a rename or a highlight edit can change a file in a known
 *  capture. A replacement folder at the old path keeps neither file. */
export function keepsListedFile(dir: string, stamp: string): boolean {
  try {
    const prior = decodeCatalogStamp(stamp);
    if (!prior) return false;
    if (fileStamp(statSync(join(dir, "doc.md"))) === prior.document) return true;
    return logFiles(join(dir, "annotations.jsonl")).some(file => prior.logs.includes(fileStamp(statSync(file))));
  } catch { return false; }
}

// The questions and plans are display projections. Losing a field in one
// must not erase the evidence that another device's work is missing.
type Revision = Pick<Annotation, "id" | "rev" | "ts">;
export const versionOf = ({ id, rev, ts }: Revision) => JSON.stringify([id, rev, ts]);
export function revisionsOf(owner: string, marks: Annotation[]): Revision[] {
  return marks.filter(a => a.item === owner).map(({ id, rev, ts }) => ({ id, rev, ts }));
}
export function combineRevisions(older: Revision[] = [], current: Revision[] = []) {
  return [...new Map([...older, ...current].map(r => [versionOf(r), r])).values()];
}
const validIdentity = (r: Revision) => !!r && typeof r.id === "string" && Number.isSafeInteger(r.rev) && r.rev > 0 && typeof r.ts === "string";

// A damaged timestamp can still be a string. Check which copy of the
// identities survived before asking for work missing from the local logs.
// Only marked rows need a checksum, and a normal display hit never hashes.
type SavedRow = SourceRow & { history?: { id: string; hash: string } };
// The folder's place in the library, not the library's own path: the same library is reached as ~/Ore and by its real path.
const historyHash = (dir: string, id: string, revisions: Revision[]) => sha256(JSON.stringify([join(basename(dirname(dirname(dir))), basename(dirname(dir)), basename(dir)), id, revisions]));
/** The row as saved: its folder relative to the library and its files by name, so the same library read through
 *  another path (~/Ore is a link to it) reads it as it is (F2168), and a copied index names no folder of another. */
export function encode(lib: Library, row: SourceRow) {
  const { dir } = row;
  const name = (file: string | undefined) => file === undefined ? undefined : basename(file);
  const details = { ...row.details, source_file: name(row.details.source_file), thumbnail: name(row.details.thumbnail),
    course_cover: name(row.details.course_cover), ...(row.details.original_view !== undefined && { original_view: name(row.details.original_view) }) };
  const saved = { ...row, dir: relative(lib.root, dir), details };
  if (!row.revisions.length) return JSON.stringify(saved);
  const id = row.meta.id;
  return JSON.stringify({ ...saved, history: { id, hash: historyHash(dir, id, row.revisions) } });
}

function checkedHistory(dir: string, { history, revisions }: SavedRow) {
  if (typeof history?.id !== "string" || !Array.isArray(revisions) || !revisions.every(validIdentity)) return;
  if (history.hash === historyHash(dir, history.id, revisions)) return { id: history.id, revisions };
}

/** A display row with missing details can still warn of missing work.
 *  Never use it to identify a readable copy or skip a file check. */
export function recoveredHistory(lib: Library, stored: Stored) {
  try {
    if (resolve(stored.dir) !== stored.dir || dirname(dirname(stored.dir)) !== paths.items(lib)) return;
    return checkedHistory(stored.dir, JSON.parse(stored.data));
  } catch { return; }
}

type ReadMode = "complete" | "partial" | "preview";

/** Display needs a complete cache hit. A warning or a check for lost work
 *  can still use each intact identity when another one is damaged. */
export function decode(lib: Library, stored: Stored, mode: ReadMode = "complete"): SourceRow | undefined {
  return readRow(lib, stored, mode)?.row;
}

function readRow(lib: Library, stored: Stored, mode: ReadMode) {
  try {
    const row: SavedRow = JSON.parse(stored.data);
    if (typeof row.dir !== "string" || join(lib.root, row.dir) !== stored.dir) return;
    row.dir = stored.dir;
    if (resolve(row.dir) !== row.dir || dirname(dirname(row.dir)) !== paths.items(lib)) return;
    if (row.details.path !== relative(lib.root, join(row.dir, "doc.md"))) return;
    let missingMarks = false;
    let checkLogs: ListedFolder["checkLogs"];
    for (const key of ["questions", "tries", "links"] as const) if (!Array.isArray(row[key])) {
      if (mode !== "partial") return;
      if (key !== "links") missingMarks = true;
      row[key] = [];
    }
    if (row.firstHighlight !== undefined && typeof row.firstHighlight !== "string") {
      if (mode !== "partial") return;
      row.firstHighlight = undefined;
    }
    if (mode === "partial") {
      const seen = checkedHistory(stored.dir, row);
      if (seen && seen.id !== row.meta.id) return;
      // Earlier lists kept the only revision identity on the mark itself.
      // Keep its warning even if the passage or answer can't be displayed.
      const marks = [...row.questions, ...row.tries];
      row.revisions = seen?.revisions ?? revisionsOf(row.meta.id, marks.filter(validIdentity));
      if (!seen && (missingMarks || row.revisions.length !== marks.length)) {
        // An interrupted list recorded no filenames. It cannot confirm
        // a duplicate. Beside an unrelated download, still wait if the
        // lost entry could hide an answer or a whole set of marks.
        const uncertain = missingMarks ? !!row.firstHighlight || !!marks.length
          : marks.some(a => !a || a.item !== row.meta.id || (!validIdentity(a) && (a.rev !== undefined || a.answers?.length)));
        checkLogs = stored.stamp === "" && row.unavailable && !row.history && !uncertain ? "copy" : "always";
      }
      row.questions = row.questions.filter(validRevision);
      row.tries = row.tries.filter(validRevision);
    } else {
      if (!row.questions.every(validRevision) || !row.tries.every(validRevision)) return;
      // Earlier lists have no separate evidence. Keep their offline
      // preview and refresh marked rows once the files are available.
      if (row.revisions === undefined && !row.history && (mode === "preview" || (!row.questions.length && !row.tries.length)))
        row.revisions = revisionsOf(row.meta.id, [...row.questions, ...row.tries]);
      if (!Array.isArray(row.revisions) || !row.revisions.every(validIdentity)) return;
      if (!row.unavailable && (row.revisions.length || row.questions.length || row.tries.length)) {
        const marks = revisionsOf(row.meta.id, [...row.questions, ...row.tries]);
        if (row.revisions.length !== marks.length || marks.some((m, i) => versionOf(m) !== versionOf(row.revisions[i]!))) return;
      }
    }
    delete row.history;
    for (const key of ["source_file", "thumbnail", "course_cover", "original_view"] as const) {
      const file = row.details[key];
      if (file === undefined) continue;
      if (typeof file !== "string" || !file || basename(file) !== file || file === ".." || file === ".") return;
      row.details[key] = join(row.dir, file);
    }
    row.meta = parseItemMeta(row.meta);
    return { row, checkLogs };
  } catch { return; }
}

// A targeted read can confirm a rename or archive in a different folder
// since the last list. Remember only the exact details to display during
// a download. The choice never authorizes edits or clears a warning.
// By the folder's place in the library, so the choice holds through either spelling of its path (second review of #860).
export const choice = (lib: Library, { dir, meta }: Pick<Item, "dir" | "meta">) => sha256(JSON.stringify([relative(lib.root, dir), meta]));

function readCatalog<T>(lib: Library, read: (db: Database) => T): T | undefined {
  let db: Database | undefined;
  try {
    db = new Database(paths.index(lib), { readonly: true });
    // A writer never blocks this read (WAL). What does is an `ore` process closing the index last, which locks it
    // to checkpoint, a few milliseconds or on a slow disk over half a second: not waiting it out turned that into
    // "no saved list" (F2237). The full read runs beside this one, so waiting holds nothing up.
    db.exec("pragma busy_timeout = 5000");
    return read(db);
  } catch { return; }
  finally { db?.close(); }
}

const meta = (db: Database, key: string) => db.query<{ value: string }, [string]>("select value from meta where key = ?").get(key)?.value;
/** A saved list this library can read: a complete walk saved it, for this library, in this row format. */
const listed = (db: Database, lib: Library) => meta(db, LISTING.format) === FORMAT && meta(db, LISTING.library) === realRoot(lib) ? meta(db, LISTING.listed) : undefined;
/** What a save checks it still follows: no complete walk or targeted read committed since. */
const lists = (db: Database) => `${meta(db, LISTING.listed) ?? ""}/${meta(db, LISTING.confirmed) ?? ""}`;

/** Observe just the generation before opening the first requested file.
 *  No lock is held while we wait on a source. */
export const catalogRevision = (lib: Library) => readCatalog(lib, (db) => {
  const walk = listed(db, lib);
  return walk === undefined ? undefined : { walk, generation: generation(db) };
});

// A targeted batch saves each choice with the generation it committed in. A later batch that began before an
// earlier one committed for the same source can't overwrite it, and a complete walk since retires them all.
const order = (value: string | undefined) => Number(value?.slice(value.lastIndexOf(":") + 1));

export function rememberChoices(lib: Library, observed: ReturnType<typeof catalogRevision>, choices: ReadonlyMap<string, string | undefined>) {
  if (!observed || !choices.size) return;
  let db: Database;
  try { db = new Database(paths.index(lib), { readwrite: true, create: false }); }
  catch { return; }
  try {
    db.exec("pragma busy_timeout = 0");
    db.transaction(() => {
      if (listed(db, lib) !== observed.walk) return;
      // Check the whole batch before writing. A newer confirmation of
      // another article is independent, even if it finished mid-read.
      for (const id of choices.keys()) if (order(meta(db, LISTING.choice + id)) > observed.generation) return;
      const next = bumpGeneration(db);
      for (const [id, value] of choices) db.run("insert or replace into meta values (?,?)", [LISTING.choice + id, `${value ?? ""}:${next}`]);
      // A full refresh that began before this read cannot retire its choice.
      db.run("insert or replace into meta values (?, ?)", [LISTING.confirmed, String(next)]);
    })();
  } catch { /* A read can succeed without the index. */ }
  finally { db.close(); }
}

/** A complete walk: a new generation that retires every choice, saved with the folders it saw. */
export function replaceListing(db: Database, folders: number) {
  db.run("delete from meta where key glob ?", [LISTING.choice + "*"]);
  const next = bumpGeneration(db);
  for (const [key, value] of [[LISTING.listed, next], [LISTING.folders, folders], [LISTING.format, FORMAT]] as const)
    db.run("insert or replace into meta values (?, ?)", [key, String(value)]);
}

/** Write a walk's rows. `all`: no list this library can read was saved before, so every display row goes first. */
export function saveListing(db: Database, lib: Library, rev: string, changed: (Stored & { id: string })[], removed: string[], all: boolean, folders: number) {
  db.transaction(() => {
    // Take the write lock only after reading files. A concurrent refresh or reindex
    // that finished during the scan owns the next snapshot.
    db.run("delete from meta where key = ''");
    if (lists(db) !== rev) return;
    if (all) db.run("update sources set stamp = null, row = null");
    else for (const dir of removed) db.run("update sources set stamp = null, row = null where path = ?", [relative(lib.root, dir)]);
    // The queue's id on a row is the one the index read from the folder; only the index changes it.
    const write = db.query(`insert into sources (path, id, stamp, row) values (?,?,?,?) on conflict (path) do update set stamp = excluded.stamp,
      row = excluded.row, id = case when indexed = 1 then id else excluded.id end`);
    // A folder another process deleted after the walk read it is not saved: the list would show it until the next walk (F2222).
    for (const row of changed) {
      if (existsSync(join(row.dir, "doc.md")) || existsSync(join(row.dir, ".doc.md.icloud"))) write.run(relative(lib.root, row.dir), row.id, row.stamp, row.data);
      else db.run("update sources set stamp = null, row = null where path = ?", [relative(lib.root, row.dir)]);
    }
    // A folder neither the list nor the queue has a use for.
    db.run("delete from sources where indexed = 0 and row is null");
    replaceListing(db, folders);
  })();
}

export function previous(db: Database, lib: Library) {
  return db.transaction(() => {
    const walk = listed(db, lib), rev = lists(db);
    const saved = walk === undefined ? [] : db.query<{ path: string; stamp: string; row: string }, []>("select path, stamp, row from sources where row is not null order by path").all();
    const pending = walk === undefined ? [] : db.query<{ key: string; value: string }, [string]>("select key, value from meta where key glob ?").all(LISTING.choice + "*");
    const choices = new Map<string, string>();
    for (const row of pending) {
      const hash = row.value.slice(0, row.value.lastIndexOf(":"));
      if (hash) choices.set(row.key.slice(LISTING.choice.length), hash);
    }
    const rows = new Map(saved.map((r) => [join(lib.root, r.path), { dir: join(lib.root, r.path), stamp: r.stamp, data: r.row }]));
    return { rev, saved: walk !== undefined, folders: Number(walk === undefined ? 0 : meta(db, LISTING.folders) ?? 0), choices, rows };
  })();
}

/** Last complete list at launch. Do not open or upgrade the main index, wait on a
 *  writer, scan folders, or infer an empty library from a cache miss. */
export function cachedCatalog(lib: Library): SourceRow[] | null {
  const documents = cachedDocuments(lib);
  return documents && oncePerId(documents.map(({ row }) => row));
}

export type ListedFolder = Pick<SourceRow, "firstHighlight" | "revisions"> & {
  id: string;
  title: string;
  stamp: string;
  checkLogs?: "copy" | "always";
};

/** Keep the identity of every folder separate from the one shown per source. */
export function lastListing(lib: Library, rows = cachedRows(lib)) {
  const docs: SourceRow[] = [];
  const folders = new Map<string, ListedFolder>();
  if (rows) for (const stored of rows.values()) {
    const decoded = readRow(lib, stored, "partial");
    if (!decoded) {
      const saved = recoveredHistory(lib, stored);
      if (saved) folders.set(stored.dir, { ...saved, stamp: "", title: "", firstHighlight: undefined });
      continue;
    }
    const { row, checkLogs } = decoded;
    docs.push(row);
    folders.set(row.dir, {
      id: row.meta.id, title: row.meta.title, stamp: stored.stamp, firstHighlight: row.firstHighlight,
      revisions: row.revisions, checkLogs,
    });
  }
  // A warning keeps the selected folder from being mistaken for a Finder
  // duplicate. Neither it nor the runner-up can establish ownership.
  const selected = new Map(oncePerId(docs).map(row =>
    [row.meta.id, { dir: row.dir, available: !row.unavailable }]));
  return { folders, selected };
}

/** Keep all folders, including copies, until the first scan has accounted for moves and deletions. */
export function cachedDocuments(lib: Library) {
  const rows = cachedRows(lib);
  if (!rows) return null;
  const out: { row: SourceRow; stamp: string }[] = [];
  for (const stored of rows.values()) {
    const row = decode(lib, stored, "preview");
    if (!row) return null;
    out.push({ row, stamp: stored.stamp });
  }
  return out;
}

function cachedRows(lib: Library) {
  const saved = readCatalog(lib, (db) => previous(db, lib));
  return saved?.saved ? saved.rows : null;
}
