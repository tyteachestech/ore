import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmdirSync, unlinkSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { writeAtomic } from "../fsutil.ts";
import { paths, type Library } from "../library.ts";
import { withLock } from "../lock.ts";
import { Away, BlockedPath, Changed, synced, type Files } from "./client.ts";

// The Mac's library folder as Ore Sync sees it. Each write takes the library's lock, as every core write does, and
// lands only if the file is still what sync read: the app or an agent may have written it in between.

const same = (a: Uint8Array | null, b: Uint8Array | null) => (a === null || b === null ? a === b : a.byteLength === b.byteLength && a.every((x, i) => x === b[i]));
const now = (path: string): Uint8Array | null => (existsSync(path) ? new Uint8Array(readFileSync(path)) : null);
/** Where iCloud Drive leaves a stand-in for a file it took off the disk to save room: `.name.icloud`. */
const standIn = (full: string) => join(dirname(full), `.${basename(full)}.icloud`);

// Classify only the file operation, never a lock, connection or library-wide failure.
function onDisk<T>(path: string, operation: () => T): T {
  try {
    return operation();
  } catch (e) {
    const { code, syscall } = e as NodeJS.ErrnoException;
    if (code === "ENAMETOOLONG") throw new BlockedPath(`Ore Sync is waiting for “${path}”. Shorten its name or path on the other device.`);
    if (code === "EISDIR" || code === "ENOTDIR" || (code === "EEXIST" && syscall === "mkdir")) {
      throw new BlockedPath(`Ore Sync is waiting for “${path}”. A file and folder share a name. Rename one of them to sync both.`);
    }
    throw e;
  }
}

export function folderFiles(lib: Library): Files {
  const at = (p: string) => {
    const full = join(lib.root, p);
    // Judged as the disk will read it (`a/../.git` is `.git`), not as it was spelled.
    const rel = relative(lib.root, full).split(sep).join("/");
    if (!rel || rel === ".." || rel.startsWith("../") || !synced(rel)) throw new Error(`Ore Sync won't write outside the library: ${p}`);
    return full;
  };
  const walk = (dir: string, out: string[]) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      const rel = relative(lib.root, full).split(sep).join("/");
      if (!synced(rel) || e.isSymbolicLink()) continue;
      // A file iCloud took off the disk is still his: listed under its own name, so it is never sent as a delete.
      const away = /^\.(.+)\.icloud$/.exec(e.name);
      if (away) {
        if (!existsSync(join(dir, away[1]!))) out.push(rel.slice(0, rel.length - e.name.length) + away[1]);
        continue;
      }
      // A write cut off midway isn't a file of the library.
      if (/^\..*\.tmp$/.test(e.name)) continue;
      if (e.isDirectory()) walk(full, out);
      else if (e.isFile()) out.push(rel);
    }
  };
  return {
    async list() {
      const out: string[] = [];
      walk(lib.root, out);
      return out;
    },
    read: async (p) => {
      const full = at(p);
      if (!existsSync(full) && existsSync(standIn(full))) {
        // Asks iCloud to bring it back, for the next sync; until then it is left as it is.
        if (process.platform === "darwin") spawn("brctl", ["download", full], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
        throw new Away(p);
      }
      return onDisk(p, () => now(full));
    },
    write: (p, bytes, before) =>
      withLock(paths.lock(lib), () => {
        const full = at(p);
        if (!same(onDisk(p, () => now(full)), before)) throw new Changed(p);
        onDisk(p, () => writeAtomic(full, bytes));
      }),
    remove: (p, before) =>
      withLock(paths.lock(lib), () => {
        const full = at(p);
        if (!same(onDisk(p, () => now(full)), before)) throw new Changed(p);
        if (existsSync(full)) onDisk(p, () => unlinkSync(full));
        // Folders the delete left empty go too, as on the device it came from.
        for (let d = dirname(full); d !== lib.root && d.startsWith(lib.root) && existsSync(d) && !readdirSync(d).length; d = dirname(d)) rmdirSync(d);
      }),
  };
}
