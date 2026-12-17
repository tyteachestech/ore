import type { Database } from "bun:sqlite";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { annotationRevs, isQuestionOnly, readAnnotations, waitingForHighlights } from "./annotations.ts";
import {
  catalogRevision, catalogStamp, choice, combineRevisions, decode, decodeCatalogStamp, encode, lastListing, previous,
  recoveredHistory, rememberChoices, replaceListing, revision, revisionsOf, VERSION, type Stored,
} from "./catalog-cache.ts";
import { openDb } from "./db.ts";
import { diskStampOf, errorLine, latestRevs } from "./fsutil.ts";
import { courseCoverFile, thumbnailFile } from "./ingest/thumbnail.ts";
import { findItem, itemFolders, oncePerId, readItemDir, sourceFile, sourceWaiting, unavailableOriginals, wordCount, type Item } from "./items.ts";
import { paths, type Library } from "./library.ts";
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

/** The app accepts the whole targeted refresh or none of it. A failed
 *  document or note read must leave all previous choices intact. */
export function listedSourceRows(lib: Library, refs: string[]) {
  const observed = catalogRevision(lib);
  const choices = new Map<string, string | undefined>();
  const rows: SourceRow[] = [];
  for (const ref of new Set(refs)) {
    let copies = false, item: Item;
    try { item = listedItem(lib, ref, () => { copies = true; }); }
    catch (e) {
      // A removed source drops out of the list.
      if (!(e instanceof Error && e.message.startsWith("no item matches"))) throw e;
      choices.set(ref.toUpperCase(), undefined);
      continue;
    }
    rows.push(sourceRow(lib, item));
    choices.set(item.meta.id, copies ? choice(item) : undefined);
  }
  rememberChoices(lib, observed, choices);
  return rows;
}

function highlightDetails(item: Item) {
  const latest = latestRevs(annotationRevs(item.dir));
  const marks = readAnnotations(item, latest);
  const questions = questionsIn(item, marks), tries = triesIn(item, marks);
  return {
    hidden: isQuestionOnly(item, latest),
    // Keep one ID from the append-only history, whatever marks it carries.
    // Only the live log can confirm it still belongs to this document.
    firstHighlight: latest.find(a => a.item === item.meta.id)?.id,
    revisions: revisionsOf(item.meta.id, [...questions, ...tries]),
    questions, tries,
  };
}

function rowFor(lib: Library, item: Item, highlights = highlightDetails(item)) {
  const { dir, meta } = item;
  const original_view = originalViewFile(item);
  const note = readNotes(item);
  return {
    dir, meta, ...highlights, links: linkLines(note),
    details: {
      path: relative(lib.root, item.docPath), source_file: sourceFile(item),
      thumbnail: thumbnailFile(item), course_cover: meta.course ? courseCoverFile(item) : undefined,
      words: wordCount(item.body), has_notes: note.trim() !== "",
      ...(original_view && { original_view }),
    },
  };
}

export type SourceRow = ReturnType<typeof sourceRow> & { unavailable?: string };

export { cachedCatalog, cachedDocuments } from "./catalog-cache.ts";

/** Reader and a single-row refresh use the same source. The document supplies every word. */
export function listedItem(lib: Library, ref: string, onCopies?: () => void) {
  return findItem(lib, ref, { readOnly: true, onCopies });
}

/** Native part of doc.md's fileStamp. A partial row has no stamp. */
export function documentDiskStamp(stamp: string): string | undefined {
  return diskStampOf(decodeCatalogStamp(stamp)?.document);
}

function save(db: Database, rev: string | undefined, changed: Stored[], removed: string[], all = false) {
  db.transaction(() => {
    // Take the write lock only after reading files. A concurrent refresh or reindex
    // that finished during the scan owns the next snapshot.
    db.run("delete from meta where key = ''");
    if (revision(db) !== rev) return;
    if (!rev?.startsWith(VERSION)) {
      db.run("drop table if exists catalog");
      db.run("create table catalog(dir text primary key, stamp text, data text)");
    }
    if (all) db.run("delete from catalog");
    else for (const dir of removed) db.run("delete from catalog where dir = ?", [dir]);
    const write = db.query("insert or replace into catalog values (?,?,?)");
    for (const row of changed) write.run(row.dir, row.stamp, row.data);
    replaceListing(db);
  })();
}

/** Both lists use one walk. A missing, busy or damaged index never makes the files inaccessible. */
export function sourceCatalog(lib: Library, unavailable: string[] = []): SourceRow[] {
  let db: Database | undefined;
  try {
    let before: ReturnType<typeof previous> | undefined;
    try {
      db = openDb(lib, 30);
      before = previous(db, lib);
    } catch { /* no usable cache */ }
    const readError = (dir: string, e: unknown) => (e as { code?: string } | null)?.code === "EBUSY"
      ? errorLine(e) : `Couldn’t read ${relative(lib.root, dir)}/doc.md or its notes. ${errorLine(e)}`;
    const remaining = new Set(before?.rows.keys());
    let rows: SourceRow[] = [];
    const blocked = new Map<string, string>();
    const incomplete = new Map<string, string>();
    // Resolve copies before serializing. A warning can affect a row that
    // otherwise matched its stamp, or one we just read for the first time.
    const changed = new Map<SourceRow, string>();
    let complete = true;
    const lost = (error: unknown, folder: string) => {
      complete = false;
      const reason = errorLine(error);
      unavailable.push(reason);
      blocked.set(folder, reason);
      // No children were listed. Keep just this folder’s last known rows so
      // Feed can still recognise saved posts, including archived ones.
      if (before) for (const stored of before.rows.values()) {
        if (stored.dir !== folder && !stored.dir.startsWith(folder + "/")) continue;
        const row = decode(lib, stored, "partial");
        if (row) rows.push({ ...row, unavailable: reason });
      }
    };
    // A library that had sources and has no items folder has lost it (moved, a restore half done, a disk not there):
    // its sources are not available, which is not the same as none. Saved as none, the list said so (F2167).
    if (before?.rows.size && !existsSync(paths.items(lib))) lost(new Error("The items folder is missing from your library. Put it back, or restore it from the library’s history."), paths.items(lib));
    for (const dir of itemFolders(lib, lost)) {
      const known = before?.rows.get(dir);
      let item: Item | undefined;
      let names: string[] = [];
      let highlights: ReturnType<typeof highlightDetails> | undefined;
      const waiting = (reason: string) => {
        const last = known && decode(lib, known, "partial");
        if (item) {
          // A missing device log may hold a newer revision of a copied
          // highlight. A missing source note affects only its own folder.
          if (!highlights) incomplete.set(item.meta.id, reason);
          // The document still tells us the URL, skills and archive status. A
          // partial row keeps Feed accurate but never validates a later read.
          const prior = last?.meta.id === item.meta.id ? last : undefined;
          const recovered = !last && known ? recoveredHistory(lib, known) : undefined;
          const revisions = recovered?.id === item.meta.id ? recovered.revisions : prior?.revisions;
          const row: SourceRow = {
            dir, meta: item.meta, hidden: highlights?.hidden ?? prior?.hidden ?? false, unavailable: reason,
            // Remember work already seen on either read, even if only
            // the source note is missing. Study skips unavailable rows.
            firstHighlight: highlights?.firstHighlight ?? prior?.firstHighlight,
            revisions: combineRevisions(revisions, highlights?.revisions),
            questions: latestRevs([...(prior?.questions ?? []), ...(highlights?.questions ?? [])]),
            tries: latestRevs([...(prior?.tries ?? []), ...(highlights?.tries ?? [])]),
            links: prior?.links ?? [],
            details: {
              source_file: undefined, thumbnail: undefined, course_cover: undefined, ...prior?.details,
              path: relative(lib.root, item.docPath), words: wordCount(item.body),
              has_notes: prior?.details.has_notes ?? (names.includes("notes.md") || names.some(waitingForNote)),
            },
          };
          remaining.delete(dir);
          rows.push(row);
          changed.set(row, "");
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
        const sig = names.some(waitingForDetails) ? "" : catalogStamp(dir, names);
        remaining.delete(dir);
        const cached = sig && known?.stamp === sig && decode(lib, known);
        if (cached) {
          rows.push(cached);
          continue;
        }
        item = readItemDir(dir);
        if (names.some(waitingForHighlights)) {
          waiting(sourceWaiting(dir));
          continue;
        }
        highlights = highlightDetails(item);
        if (!sig) {
          waiting(sourceWaiting(dir));
          continue;
        }
        const row = rowFor(lib, item, highlights);
        rows.push(row);
        changed.set(row, sig);
      } catch (e) {
        waiting(readError(dir, e));
      }
    }
    if (incomplete.size) for (const row of rows) {
      const reason = incomplete.get(row.meta.id);
      if (reason && !row.unavailable) {
        row.unavailable = reason;
        complete = false;
      }
    }
    if (blocked.size) {
      // The folder walk reports missing folders first. Restore list order
      // before choosing the winner among duplicates, including prior ones.
      rows.sort((a, b) => a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0);
      const listing = lastListing(lib, before?.rows ?? new Map());
      const { forItem } = unavailableOriginals(lib, blocked, listing);
      const local = new Set<string>();
      const waiting = new Map<string, SourceRow>();
      for (const row of rows) {
        if (row.unavailable) {
          if (!row.meta.preview && listing.selected.get(row.meta.id)?.dir === row.dir
            && (blocked.has(row.dir) || blocked.has(dirname(row.dir)))) waiting.set(row.meta.id, row);
          continue;
        }
        let reason: string | undefined;
        try { reason = forItem(row, changed.has(row) ? "read" : "unchanged"); }
        catch (e) { reason = readError(row.dir, e); }
        if (reason) {
          row.unavailable = reason;
          complete = false;
        } else local.add(row.meta.id);
      }
      if (before?.choices.size && waiting.size) for (const row of rows) {
        if (waiting.has(row.meta.id) && !row.meta.preview && changed.get(row) && before.choices.get(row.meta.id) === choice(row))
          waiting.set(row.meta.id, row);
      }
      // An old row from a missing folder can only stand in when the
      // document is unavailable. Its log may now identify another source.
      rows = rows.filter(row => {
        // If no copy is safe, keep the selected article's title and URL
        // with its warning. A preview must never hide a saved source.
        if (!local.has(row.meta.id)) return !waiting.has(row.meta.id) || waiting.get(row.meta.id) === row;
        if (!blocked.has(row.dir)) return true;
        if (row.unavailable && !unavailable.includes(row.unavailable)) unavailable.push(row.unavailable);
        return false;
      });
    }
    const selected = oncePerId(rows, row => {
      if (!row.unavailable && existsSync(join(row.dir, ".doc.md.icloud"))) {
        row.unavailable = sourceWaiting(row.dir);
        // Both folders were listed. Save the warning with the other rows,
        // but check this source again even if the document hasn't changed.
        changed.set(row, "");
      }
    });
    if (complete && db && before) {
      const writes: Stored[] = [];
      for (const [row, stamp] of changed) {
        const known = before.rows.get(row.dir), data = encode(row);
        if (known?.stamp !== stamp || known.data !== data) writes.push({ dir: row.dir, stamp, data });
      }
      // Even an unchanged complete list supersedes a targeted read still
      // in flight. Only the generation changes on that path.
      // Rows read under the library's other spelling are saved under this one, all at once: no table of both.
      if (before.respelled) {
        const written = new Set(writes.map((w) => w.dir));
        for (const [dir, stored] of before.rows) if (!remaining.has(dir) && !written.has(dir)) writes.push(stored);
      }
      try { save(db, before.rev, writes, [...remaining], before.respelled); } catch { /* a later read can cache it */ }
    }
    return selected;
  } finally { db?.close(); }
}
