import { existsSync, readFileSync, rmSync } from "node:fs";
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

function recorded(lib: Library, item: Item) {
  try {
    const match = /^((?:redo:)?[0-9a-f]{64}) ([0-9a-f]{64})$/.exec(readFileSync(receipt(lib, item), "utf8"));
    if (match) return { original: match[1]!, current: match[2]! };
  } catch { /* An absent or unreadable receipt cannot vouch for a change. */ }
}

const digest = (item: Item) => sha256(readFileSync(item.docPath, "utf8"));

/** Called under the library lock, as are the automatic writes and Undo below. */
export function saveKeptPost(lib: Library, item: Item, saved: string) {
  writeAtomic(item.docPath, saved);
  const version = sha256(saved);
  remember(lib, item, version, version);
  return version;
}

/** An intervening edit breaks the chain, even if the next write is automatic. */
export function saveAutomaticUpdate(lib: Library, item: Item, saved: string) {
  const proof = existsSync(receipt(lib, item)) && recorded(lib, item);
  const original = proof && proof.current === digest(item) && proof.original;
  writeAtomic(item.docPath, saved);
  if (original) remember(lib, item, original, sha256(saved));
}

export function sameKeptPost(lib: Library, item: Item, version: string) {
  const current = digest(item);
  if (current === version) return true;
  const proof = recorded(lib, item);
  return proof?.original === version && proof.current === current;
}

/** Only a preview released by a guarded Undo is still needed for Redo.
 *  Record it before releasing it. A failed save must leave Undo retryable. */
export function releaseForRedo(lib: Library, item: Item, version: string, saved: string) {
  const previous = digest(item);
  writeAtomic(receipt(lib, item), `redo:${version} ${sha256(saved)}`);
  try { writeAtomic(item.docPath, saved); }
  catch (e) {
    remember(lib, item, version, previous);
    throw e;
  }
}

export function redoVersion(lib: Library, item: Item) {
  const proof = recorded(lib, item);
  if (!proof?.original.startsWith("redo:")) return;
  return proof.current === digest(item) ? proof.original.slice(5) : "changed";
}

export function forgetPreview(lib: Library, item: Item) {
  try { rmSync(receipt(lib, item), { force: true }); } catch { /* Cleanup is best effort. */ }
}
