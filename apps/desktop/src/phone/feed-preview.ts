import { cachedDocuments, documentDiskStamp } from "../../../../packages/core/src/catalog";
import { feedView } from "../../../../packages/core/src/feeds";
import { parseFrontmatter } from "../../../../packages/core/src/frontmatter";
import { oncePerId, parseItemMeta, type Item } from "../../../../packages/core/src/items";
import type { Library } from "../../../../packages/core/src/library";
import { openingDocuments } from "./fs";

/** A restored index tells us which posts were kept when Ore closed. Check the local documents
 *  that have arrived or changed since, without building an index from a partly loaded library. */
export async function previewFeed(lib: Library) {
  const cached = cachedDocuments(lib);
  if (!cached) return null;
  const stamps = new Map(cached.map(({ row, stamp }) => [row.details.path, documentDiskStamp(stamp)]));
  const sources = new Map<string, Pick<Item, "meta" | "dir">>(cached.map(({ row }) => [row.details.path, row]));
  const current = await openingDocuments(stamps, (path, text) => {
    if (text === null) sources.delete(path);
    else try {
      const dir = lib.root + "/" + path.slice(0, -"/doc.md".length);
      sources.set(path, { dir, meta: parseItemMeta(parseFrontmatter(text).data) });
    } catch { /* As in sourceCatalog, a broken document keeps its last known URL. */ }
  });
  if (!current) return null;
  const ordered = [...sources.values()].sort((a, b) => a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0);
  return feedView(lib, new Date(), false, oncePerId(ordered));
}
