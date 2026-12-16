import { Database } from "bun:sqlite";
import { dirname, join, relative, resolve } from "node:path";
import type { SourceRow } from "./catalog.ts";
import { oncePerId, parseItemMeta } from "./items.ts";
import { paths, type Library } from "./library.ts";

// Display data only. No body, review state or write goes through this table. A new version
// invalidates just the catalog, leaving search and the review queue alone.
export const VERSION = "5/";
export type Stored = { dir: string; stamp: string; data: string };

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

/** Keep all folders, including copies, until the first scan has accounted for moves and deletions. */
export function cachedDocuments(lib: Library) {
  let db: Database | undefined;
  try {
    db = new Database(paths.index(lib), { readonly: true });
    db.exec("pragma busy_timeout = 0");
    const { rev, rows } = previous(db);
    if (!rev?.startsWith(VERSION)) return null;
    const out: { row: SourceRow; stamp: string }[] = [];
    for (const stored of rows.values()) {
      const row = decode(lib, stored);
      if (!row) return null;
      out.push({ row, stamp: stored.stamp });
    }
    return out;
  } catch { return null; }
  finally { db?.close(); }
}
