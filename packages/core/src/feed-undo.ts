import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256, writeAtomic } from "./fsutil.ts";
import type { Item } from "./items.ts";
import type { Library } from "./library.ts";

// Feed history is local to this device. Keep only the two document digests,
// never a copy of the post or a list of fields a learner cannot edit.
const receipt = (lib: Library, item: Item) => join(lib.root, ".ore", "feed-undo", sha256(item.meta.id));

function remember(lib: Library, item: Item, original: string, current: string) {
  try { writeAtomic(receipt(lib, item), `${original} ${current}`); }
  catch { /* The source is saved. Only its exact original bytes allow Undo without a receipt. */ }
}

function originalVersion(lib: Library, item: Item, current: string) {
  try {
    const [original, last] = readFileSync(receipt(lib, item), "utf8").split(" ");
    if (last === current) return original;
  } catch { /* An absent or unreadable receipt cannot vouch for a change. */ }
}

/** Called under the library lock, as are the automatic writes and Undo below. */
export function saveKeptPost(lib: Library, item: Item, saved: string) {
  writeAtomic(item.docPath, saved);
  const version = sha256(saved);
  remember(lib, item, version, version);
  return version;
}

/** An intervening edit breaks the chain, even if the next write is automatic. */
export function saveAutomaticUpdate(lib: Library, item: Item, saved: string) {
  const original = existsSync(receipt(lib, item)) && originalVersion(lib, item, sha256(readFileSync(item.docPath, "utf8")));
  writeAtomic(item.docPath, saved);
  if (original) remember(lib, item, original, sha256(saved));
}

export function sameKeptPost(lib: Library, item: Item, version: string) {
  const current = sha256(readFileSync(item.docPath, "utf8"));
  return current === version || originalVersion(lib, item, current) === version;
}
