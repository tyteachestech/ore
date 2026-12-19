import type { Database } from "bun:sqlite";
import { realpathSync } from "node:fs";
import type { Library } from "./library.ts";

/** The library as its real path: reached through a link (~/Ore) it is the same library, and an index copied in
 *  from another is not its index. */
export function realRoot(lib: Library) {
  try { return realpathSync(lib.root); } catch { return lib.root; }
}

/** One number for the sources table, bumped in the same commit as any write to it, by the index or the list. */
export function bumpGeneration(db: Database): number {
  db.run("insert or replace into meta values ('generation', coalesce((select value from meta where key = 'generation'), 0) + 1)");
  return generation(db);
}
export const generation = (db: Database) => Number(db.query<{ value: string }, []>("select value from meta where key = 'generation'").get()?.value ?? 0);

/** The saved list's bookkeeping in `meta`: the generation of its last complete walk (`listed`) and last targeted
 *  read (`confirmed`), the folders that walk saw, the row format it was saved for, the library the index is for
 *  (`library`, set when the index is built, never forgotten with the list), and which copy a
 *  targeted read chose for a source (`choice/<id>`). */
export const LISTING = { listed: "listed", confirmed: "confirmed", folders: "folders", library: "library", format: "format", choice: "choice/" } as const;
export function forgetListing(db: Database): void {
  db.run("delete from meta where key in (?, ?, ?, ?) or key glob ?", [LISTING.listed, LISTING.confirmed, LISTING.folders, LISTING.format, LISTING.choice + "*"]);
}
