import { Database } from "bun:sqlite";
import { statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import type { SourceRow } from "./catalog.ts";
import { fileStamp, logFiles } from "./fsutil.ts";
import { oncePerId, parseItemMeta } from "./items.ts";
import { paths, type Library } from "./library.ts";

// Display data only. No body, review state or write goes through this table. A new version
// invalidates just the catalog, leaving search and the review queue alone.
export const VERSION = "6/";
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

/** Either a rename or a highlight edit can change a file in a known
 *  capture. A replacement folder at the old path keeps neither file. */
export function keepsListedFile(dir: string, stamp: string): boolean {
  try {
    const prior = JSON.parse(stamp);
    if (!Array.isArray(prior) || !Array.isArray(prior[0])) return false;
    const [names, doc, ...logs] = prior;
    if (fileStamp(statSync(join(dir, "doc.md"))) === doc) return true;
    if (names.includes("notes.md")) logs.pop();
    return logFiles(join(dir, "annotations.jsonl")).some(file => logs.includes(fileStamp(statSync(file))));
  } catch { return false; }
}

export function decode(lib: Library, stored: Stored): SourceRow | undefined {
  try {
    const row: SourceRow = JSON.parse(stored.data);
    if (row.dir !== stored.dir || resolve(row.dir) !== row.dir || dirname(dirname(row.dir)) !== paths.items(lib)) return;
    if (row.details.path !== relative(lib.root, join(row.dir, "doc.md"))) return;
    if (!Array.isArray(row.questions) || !Array.isArray(row.tries) || !Array.isArray(row.links)) return;
    for (const file of [row.details.source_file, row.details.thumbnail, row.details.course_cover, row.details.original_view])
      if (file !== undefined && (resolve(file) !== file || dirname(file) !== row.dir)) return;
    row.meta = parseItemMeta(row.meta);
    return row;
  } catch { return; }
}

export const revision = (db: Database) => db.query<{ value: string }, []>("select value from meta where key = 'catalog'").get()?.value;

export function previous(db: Database) {
  return db.transaction(() => {
    const rev = revision(db);
    const rows = rev?.startsWith(VERSION) ? db.query<Stored, []>("select * from catalog order by dir").all() : [];
    return { rev, rows: new Map(rows.map((r) => [r.dir, r])) };
  })();
}

/** Last complete list at launch. Do not open or upgrade the main index, wait on a
 *  writer, scan folders, or infer an empty library from a cache miss. */
export function cachedCatalog(lib: Library): SourceRow[] | null {
  const documents = cachedDocuments(lib);
  return documents && oncePerId(documents.map(({ row }) => row));
}

export type ListedFolder = Pick<SourceRow, "firstHighlight" | "questions" | "tries"> & {
  id: string;
  title: string;
  stamp: string;
};

/** Keep the identity of every folder separate from the one shown per source. */
export function lastListing(lib: Library, rows?: Map<string, Stored>) {
  const docs = (rows ? catalogDocuments(lib, rows) : cachedDocuments(lib)) ?? [];
  const folders = new Map<string, ListedFolder>(docs.map(({ row, stamp }) =>
    [row.dir, { id: row.meta.id, title: row.meta.title, stamp, firstHighlight: row.firstHighlight, questions: row.questions, tries: row.tries }]));
  // A download warning identifies the source but cannot establish which
  // copy owns it. Choose first so the runner-up cannot inherit that role.
  const selected = oncePerId(docs.map(({ row }) => row));
  const listed = new Map(selected.filter(row => !row.unavailable).map(row => [row.meta.id, row.dir]));
  return { folders, listed };
}

function catalogDocuments(lib: Library, rows: Map<string, Stored>) {
  const out: { row: SourceRow; stamp: string }[] = [];
  for (const stored of rows.values()) {
    const row = decode(lib, stored);
    if (!row) return null;
    out.push({ row, stamp: stored.stamp });
  }
  return out;
}

/** Keep all folders, including copies, until the first scan has accounted for moves and deletions. */
export function cachedDocuments(lib: Library) {
  let db: Database | undefined;
  try {
    db = new Database(paths.index(lib), { readonly: true });
    db.exec("pragma busy_timeout = 0");
    const { rev, rows } = previous(db);
    if (!rev?.startsWith(VERSION)) return null;
    return catalogDocuments(lib, rows);
  } catch { return null; }
  finally { db?.close(); }
}
