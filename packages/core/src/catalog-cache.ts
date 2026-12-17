import { Database } from "bun:sqlite";
import { realpathSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { validRevision, type Annotation } from "./annotations.ts";
import type { SourceRow } from "./catalog.ts";
import { fileStamp, logFiles, sha256 } from "./fsutil.ts";
import { ulid } from "./ids.ts";
import { oncePerId, parseItemMeta, type Item } from "./items.ts";
import { paths, type Library } from "./library.ts";

// Display data only. No body, review state or write goes through this table. A new version
// invalidates just the catalog, leaving search and the review queue alone.
export const VERSION = "7/";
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
export function encode(row: SourceRow) {
  if (!row.revisions.length) return JSON.stringify(row);
  const id = row.meta.id;
  return JSON.stringify({ ...row, history: { id, hash: historyHash(row.dir, id, row.revisions) } });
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
    if (row.dir !== stored.dir || resolve(row.dir) !== row.dir || dirname(dirname(row.dir)) !== paths.items(lib)) return;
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
    for (const file of [row.details.source_file, row.details.thumbnail, row.details.course_cover, row.details.original_view])
      if (file !== undefined && (resolve(file) !== file || dirname(file) !== row.dir)) return;
    row.meta = parseItemMeta(row.meta);
    return { row, checkLogs };
  } catch { return; }
}

export const revision = (db: Database) => db.query<{ value: string }, []>("select value from meta where key = 'catalog'").get()?.value;

// A targeted read can confirm a rename or archive in a different folder
// since the last list. Remember only the exact details to display during
// a download. The choice never authorizes edits or clears a warning.
export const choice = ({ dir, meta }: Pick<Item, "dir" | "meta">) => sha256(JSON.stringify([dir, meta]));
const choicePrefix = "catalog-choice/";

function readCatalog<T>(lib: Library, read: (db: Database) => T): T | undefined {
  let db: Database | undefined;
  try {
    db = new Database(paths.index(lib), { readonly: true });
    db.exec("pragma busy_timeout = 0");
    return read(db);
  } catch { return; }
  finally { db?.close(); }
}

/** Observe just the generation before opening the first requested file.
 *  No lock is held while we wait on a source. */
export const catalogRevision = (lib: Library) => readCatalog(lib, revision);

// A complete listing starts a new generation. Within it, number successful
// batches in commit order, including selections that were cleared. Older
// generation IDs and choice hashes have no suffix and start at zero.
function confirmation(value: string | undefined) {
  const [key, order = "0"] = typeof value === "string" ? value.split(":") : [];
  return { key, order: Number(order) };
}

export function rememberChoices(lib: Library, observed: string | undefined, choices: ReadonlyMap<string, string | undefined>) {
  if (!observed?.startsWith(VERSION) || !choices.size) return;
  let db: Database;
  try { db = new Database(paths.index(lib), { readwrite: true, create: false }); }
  catch { return; }
  try {
    db.exec("pragma busy_timeout = 0");
    db.transaction(() => {
      const start = confirmation(observed), current = confirmation(revision(db));
      const next = current.order + 1;
      if (start.key !== current.key || start.order > current.order) return;
      if (!Number.isSafeInteger(start.order) || !Number.isSafeInteger(next)) return;
      if (current.order !== start.order) {
        // Check the whole batch before writing. A newer confirmation of
        // another article is independent, even if it finished mid-read.
        const last = db.query<{ value: string }, [string]>("select value from meta where key = ?");
        for (const id of choices.keys()) {
          const saved = last.get(choicePrefix + id);
          if (saved && confirmation(saved.value).order > start.order) return;
        }
      }
      for (const [id, value] of choices) {
        db.run("insert or replace into meta values (?,?)", [choicePrefix + id, `${value ?? ""}:${next}`]);
      }
      // A full refresh that began before this read cannot retire its choice.
      db.run("update meta set value = ? where key = 'catalog'", [`${current.key}:${next}`]);
    })();
  } catch { /* A read can succeed without the index. */ }
  finally { db.close(); }
}

export function replaceListing(db: Database) {
  db.run("delete from meta where key glob ?", [choicePrefix + "*"]);
  db.run("insert or replace into meta values ('catalog', ?)", [VERSION + ulid()]);
}

/** The list is saved under the spelling of the library's path that wrote it. The same folder reached another way
 *  (~/Ore is a link to it) reads those rows under its own spelling. Read as another library's, they were dropped and
 *  every source was read again, at each change of spelling (F2168). */
function respell(lib: Library, rows: Stored[]): Stored[] | undefined {
  const here = paths.items(lib), first = rows[0];
  if (!first || rows.some((r) => dirname(dirname(r.dir)) === here)) return;
  const there = dirname(dirname(first.dir));
  try { if (realpathSync(there) !== realpathSync(here)) return; } catch { return; }
  if (rows.some((r) => dirname(dirname(r.dir)) !== there)) return;
  const [from, to] = [there, here].map((p) => JSON.stringify(dirname(p) + "/").slice(1, -1)) as [string, string];
  return rows.map((r) => ({ dir: here + r.dir.slice(there.length), stamp: r.stamp, data: r.data.replaceAll(from, to) }));
}

export function previous(db: Database, lib?: Library) {
  return db.transaction(() => {
    const rev = revision(db);
    const saved = rev?.startsWith(VERSION) ? db.query<Stored, []>("select * from catalog order by dir").all() : [];
    const respelled = lib && respell(lib, saved), rows = respelled ?? saved;
    const pending = db.query<{ key: string; value: string }, [string]>("select key, value from meta where key glob ?").all(choicePrefix + "*");
    const choices = new Map<string, string>();
    for (const row of pending) {
      const hash = confirmation(row.value).key;
      if (hash) choices.set(row.key.slice(choicePrefix.length), hash);
    }
    return { rev, choices, rows: new Map(rows.map((r) => [r.dir, r])), respelled: !!respelled };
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
  return saved?.rev?.startsWith(VERSION) ? saved.rows : null;
}
