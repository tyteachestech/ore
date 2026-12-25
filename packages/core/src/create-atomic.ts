import fs, { closeSync, mkdirSync, openSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { requireLocal } from "./fsutil.ts";

/** On the Mac, put a file already on disk under a free name. The caller
 *  still owns the original, including if another writer won the name. */
export function linkIfFree(source: string, path: string): boolean {
  try {
    fs.linkSync(source, path);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw e;
  }
}

/** Publish a whole file only if its name is still free on disk. An outside editor needn't take
 *  Ore's lock. A final check followed by rename would still replace a file it just saved. */
export function createAtomic(path: string, bytes: Uint8Array, mode?: number): boolean {
  requireLocal(path);
  const dir = dirname(path);
  mkdirSync(dir, { recursive: true });
  // Independent of the target's length. The numeric suffix keeps an interrupted write out of history.
  const tmp = join(dir, `.${crypto.randomUUID()}.${process.pid}.${Date.now()}.tmp`);
  const fd = openSync(tmp, "wx", mode);
  try {
    try { writeFileSync(fd, bytes); } finally { closeSync(fd); }
    return linkIfFree(tmp, path);
  } finally {
    unlinkSync(tmp);
  }
}
