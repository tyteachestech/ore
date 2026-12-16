import type { Database } from "bun:sqlite";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { annotationRevs, annotationsPath, isQuestionOnly, readAnnotations, waitingForHighlights } from "./annotations.ts";
import { decode, previous, revision, VERSION, type Stored } from "./catalog-cache.ts";
import { openDb } from "./db.ts";
import { diskStampOf, errorLine, fileStamp, latestRevs, logFiles } from "./fsutil.ts";
import { ulid } from "./ids.ts";
import { courseCoverFile, thumbnailFile } from "./ingest/thumbnail.ts";
import { findItem, itemFolders, oncePerId, readItemDir, sourceFile, sourceWaiting, unavailableOriginals, wordCount, type Item } from "./items.ts";
import type { Library } from "./library.ts";
import { readNotes } from "./notes.ts";
import { linkLines } from "./links.ts";
import { originalViewFile } from "./original-view.ts";
import { triesIn } from "./tries.ts";
import { questionsIn } from "./questions.ts";

const waitingForNote = (name: string) => name.toLowerCase() === ".notes.md.icloud";
export const waitingForDetails = (name: string) => waitingForNote(name) || waitingForHighlights(name);

export function sourceRow(lib: Library, item: Item) {
  if (readdirSync(item.dir).some(waitingForDetails)) throw new Error(sourceWaiting(item.dir));
  return rowFor(lib, item);
}

function rowFor(lib: Library, item: Item) {
  const { dir, meta } = item;
  const original_view = originalViewFile(item);
  const latest = latestRevs(annotationRevs(dir));
  const marks = readAnnotations(item, latest);
  const note = readNotes(item);
  return {
    dir, meta, hidden: isQuestionOnly(item, latest),
    questions: questionsIn(item, marks), tries: triesIn(item, marks), links: linkLines(note),
    details: {
      path: relative(lib.root, item.docPath), source_file: sourceFile(item),
      thumbnail: thumbnailFile(item), course_cover: meta.course ? courseCoverFile(item) : undefined,
      words: wordCount(item.body), has_notes: note.trim() !== "",
      ...(original_view && { original_view }),
    },
  };
}

export type SourceRow = ReturnType<typeof sourceRow> & { unavailable?: string };
// Include the names themselves: a second device can supply a new highlight log whose
// time is older than the first one's. An atomic save can preserve size and mtime.
function stamp(dir: string, names: string[]): string {
  const files = [join(dir, "doc.md"), ...logFiles(annotationsPath(dir), names)];
  if (names.includes("notes.md")) files.push(join(dir, "notes.md"));
  return JSON.stringify([names.filter((n) => !n.startsWith(".")).sort(), ...files.map((file) => {
    const s = statSync(file);
    if (!s.isFile()) throw new Error("Expected a regular file.");
    if (file === files[0] && "unavailable" in s && s.unavailable) throw s.unavailable;
    return fileStamp(s);
  })]);
}

export { cachedCatalog, cachedDocuments } from "./catalog-cache.ts";

/** The Reader and a single-row refresh use the same source. Consult the last list
 *  only on damage, and only to rule out a substitute. The document still supplies every word. */
export function listedItem(lib: Library, ref: string) {
  return findItem(lib, ref, { readOnly: true });
}

/** Native part of doc.md's fileStamp, the first file in stamp(). A partial row has no stamp. */
export function documentDiskStamp(stamp: string): string | undefined {
  if (!stamp) return;
  try {
    const parts = JSON.parse(stamp);
    if (Array.isArray(parts) && Array.isArray(parts[0])) return diskStampOf(parts[1]);
  } catch { /* The launch preview can check the document instead. */ }
}

function save(db: Database, rev: string | undefined, changed: Stored[], removed: string[]) {
  db.transaction(() => {
    // Take the write lock only after reading files. A concurrent refresh or reindex
    // that finished during the scan owns the next snapshot.
    db.run("delete from meta where key = ''");
    if (revision(db) !== rev) return;
    if (!rev?.startsWith(VERSION)) {
      db.run("drop table if exists catalog");
      db.run("create table catalog(dir text primary key, stamp text, data text)");
    }
    for (const dir of removed) db.run("delete from catalog where dir = ?", [dir]);
    const write = db.query("insert or replace into catalog values (?,?,?)");
    for (const row of changed) write.run(row.dir, row.stamp, row.data);
    db.run("insert or replace into meta values ('catalog', ?)", [VERSION + ulid()]);
  })();
}

/** Both lists use one walk. A missing, busy or damaged index never makes the files inaccessible. */
export function sourceCatalog(lib: Library, unavailable: string[] = []): SourceRow[] {
  let db: Database | undefined;
  try {
    let before: ReturnType<typeof previous> | undefined;
    try {
      db = openDb(lib, 30);
      before = previous(db);
    } catch { /* no usable cache */ }
    const remaining = new Set(before?.rows.keys());
    let rows: SourceRow[] = [];
    const blocked = new Map<string, string>();
    const changed: Stored[] = [];
    let complete = true;
    for (const dir of itemFolders(lib, (error, folder) => {
      complete = false;
      const reason = errorLine(error);
      unavailable.push(reason);
      blocked.set(folder, reason);
      // No children were listed. Keep just this folder’s last known rows so
      // Feed can still recognise saved posts, including archived ones.
      if (before) for (const stored of before.rows.values()) {
        if (stored.dir !== folder && !stored.dir.startsWith(folder + "/")) continue;
        const row = decode(lib, stored);
        if (row) rows.push({ ...row, unavailable: reason });
      }
    })) {
      const known = before?.rows.get(dir);
      let item: Item | undefined;
      let names: string[] = [];
      const waiting = (reason: string) => {
        const last = known && decode(lib, known);
        if (item) {
          // The document still tells us the URL, skills and archive status. A
          // partial row keeps Feed accurate but never validates a later read.
          const prior = last?.meta.id === item.meta.id ? last : undefined;
          const row: SourceRow = {
            dir, meta: item.meta, hidden: prior?.hidden ?? false, unavailable: reason,
            questions: [], tries: [], links: prior?.links ?? [],
            details: {
              source_file: undefined, thumbnail: undefined, course_cover: undefined, ...prior?.details,
              path: relative(lib.root, item.docPath), words: wordCount(item.body),
              has_notes: prior?.details.has_notes ?? (names.includes("notes.md") || names.some(waitingForNote)),
            },
          };
          remaining.delete(dir);
          rows.push(row);
          const data = JSON.stringify(row);
          if (before && known?.data !== data) changed.push({ dir, stamp: "", data });
        } else if (last) {
          blocked.set(dir, reason);
          remaining.delete(dir);
          rows.push({ ...last, unavailable: reason });
        } else {
          unavailable.push(reason);
          blocked.set(dir, reason);
        }
      };
      try {
        names = readdirSync(dir);
        if (!names.includes("doc.md")) {
          if (names.includes(".doc.md.icloud")) waiting(sourceWaiting(dir));
          continue;
        }
        // A placeholder can be new even when every local file still has its old stamp.
        if (names.some(waitingForDetails)) {
          item = readItemDir(dir);
          waiting(sourceWaiting(dir));
          continue;
        }
        const sig = stamp(dir, names);
        remaining.delete(dir);
        const cached = known?.stamp === sig && decode(lib, known);
        if (cached) {
          rows.push(cached);
          continue;
        }
        item = readItemDir(dir);
        const row = rowFor(lib, item);
        rows.push(row);
        if (before) changed.push({ dir, stamp: sig, data: JSON.stringify(row) });
      } catch (e) {
        waiting((e as { code?: string } | null)?.code === "EBUSY" ? errorLine(e) : `Couldn’t read ${relative(lib.root, dir)}/doc.md or its notes. ${errorLine(e)}`);
      }
    }
    if (blocked.size) {
      // The folder walk reports missing folders first. Restore list order
      // before choosing the winner among duplicates, including prior ones.
      rows.sort((a, b) => a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0);
      const prior = oncePerId(rows.filter(row => before?.rows.has(row.dir)));
      const problemFor = unavailableOriginals(lib, blocked, prior);
      const local = new Set<string>();
      for (const row of rows) {
        if (row.unavailable) continue;
        const reason = problemFor(row);
        if (reason) {
          row.unavailable = reason;
          complete = false;
        } else local.add(row.meta.id);
      }
      // An old row from a missing folder can only stand in when the
      // document is unavailable. Its log may now identify another source.
      rows = rows.filter(row => {
        if (!blocked.has(row.dir) || !local.has(row.meta.id)) return true;
        if (row.unavailable && !unavailable.includes(row.unavailable)) unavailable.push(row.unavailable);
        return false;
      });
    }
    if (complete && db && before && (changed.length || remaining.size || !before.rev?.startsWith(VERSION))) {
      try { save(db, before.rev, changed, [...remaining]); } catch { /* a later read can cache it */ }
    }
    return oncePerId(rows);
  } finally { db?.close(); }
}
