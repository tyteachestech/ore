import { spawn } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, unlinkSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { createAtomic, linkIfFree } from "../create-atomic.ts";
import { writeAtomic } from "../fsutil.ts";
import { paths, type Library } from "../library.ts";
import { withLock } from "../lock.ts";
import { Away, BlockedPath, Changed, plain, synced, type Files } from "./client.ts";
import { hashOf } from "./crypto.ts";

// The Mac's library folder as Ore Sync sees it. Each write takes the library's lock, as every core write does, and
// lands only if the file is still what sync read: the app or an agent may have written it in between.

const same = (a: Uint8Array | null, b: Uint8Array | null) => (a === null || b === null ? a === b : a.byteLength === b.byteLength && a.every((x, i) => x === b[i]));
const now = (path: string): Uint8Array | null => (existsSync(path) ? new Uint8Array(readFileSync(path)) : null);
/** Where iCloud Drive leaves a stand-in for a file it took off the disk to save room: `.name.icloud`. */
const standIn = (full: string) => join(dirname(full), `.${basename(full)}.icloud`);

// Newer macOS keeps the name and size of an evicted file. Bun's Stats doesn't expose st_flags.
// Check the tree with the system find, pruning offloaded directories before reading inside.
export function dataless(root: string, scope: "copy" | "sync" = "copy"): Set<string> {
  if (process.platform !== "darwin") return new Set();
  const real = realpathSync(root);
  // Git can repack a snapshot while sync runs. A disappearing object directory isn't a missing
  // download. Prune only the local roots excluded by synced(). A Mac move copies those too.
  const local = scope === "sync"
    ? ["-depth", "1", "(", "-iname", ".git", "-o", "-iname", ".index", "-o", "-iname", ".ore", ")", "-prune", "-o"]
    : [];
  const check = Bun.spawnSync(["/usr/bin/find", "-P", real, ...local, "-flags", "+dataless", "-print0", "-prune"]);
  if (check.exitCode !== 0) throw new Error("Ore couldn’t check your iCloud downloads. Check the folder in Finder and try again.");
  return new Set(check.stdout.toString().split("\0").filter(Boolean).map((p) => relative(real, p)));
}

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

export function folderFiles(lib: Library, known: string[] = []): Files {
  if (lstatSync(join(lib.root, ".ore"), { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error("Check the .ore folder in your library. Ore Sync can’t use a link for its lock.");
  const offloaded = dataless(lib.root, "sync");
  if (offloaded.has("")) throw new Error("Download your library folder in Finder, then try syncing again.");
  const away = (path: string) => {
    if (!offloaded.size) return false;
    for (let p = path; dirname(p) !== p; p = dirname(p)) if (offloaded.has(p)) return true;
    return false;
  };
  const at = (p: string) => {
    const full = join(lib.root, p);
    // Judged as the disk will read it (`a/../.git` is `.git`), not as it was spelled.
    const rel = relative(lib.root, full).split(sep).join("/");
    if (!rel || rel === ".." || rel.startsWith("../") || !synced(rel)) throw new Error(`Ore Sync won't write outside the library: ${p}`);
    return full;
  };
  // A pull may precede the walk, and a path can change after we read it. Stop at the first link or placeholder.
  const unavailable = (path: string, ask = false) => {
    if (away(path)) return true;
    let full = lib.root;
    for (const part of path.split("/")) {
      full = join(full, part);
      const entry = lstatSync(full, { throwIfNoEntry: false });
      if (entry?.isSymbolicLink()) return true;
      if (!entry) {
        if (!existsSync(standIn(full))) return false;
        if (ask && process.platform === "darwin") spawn("brctl", ["download", full], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
        return true;
      }
    }
    return false;
  };
  const unchanged = (p: string, before: Uint8Array | null) => {
    const full = at(p);
    if (onDisk(p, () => unavailable(p) || !same(now(full), before))) throw new Changed(p);
    return full;
  };
  const walk = (dir: string, out: string[]) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      const rel = relative(lib.root, full).split(sep).join("/");
      if (!synced(rel)) continue;
      if (e.isSymbolicLink()) {
        offloaded.add(rel);
        continue;
      }
      if (offloaded.has(rel)) {
        out.push(rel);
        continue;
      }
      // A file iCloud took off the disk is still his: listed under its own name, so it is never sent as a delete.
      const placeholder = /^\.(.+)\.icloud$/.exec(e.name);
      if (placeholder) {
        if (!existsSync(join(dir, placeholder[1]!))) {
          const path = rel.slice(0, rel.length - e.name.length) + placeholder[1];
          offloaded.add(path);
          out.push(path);
        }
        continue;
      }
      // A write cut off midway isn't a file of the library.
      if (/^\..*\.tmp$/.test(e.name)) continue;
      if (e.isDirectory()) walk(full, out);
      else if (e.isFile()) out.push(rel);
    }
  };
  // A stopped file-to-folder move can leave just the empty directories
  // from mkdir. Only clean an empty chain where this file used to stand.
  const empty = (dir: string): boolean => {
    if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return false;
    const children = readdirSync(dir);
    if (children.length > 1 || (children.length && !empty(join(dir, children[0]!)))) return false;
    rmdirSync(dir);
    return true;
  };
  const identity = (full: string) => {
    const s = lstatSync(full, { throwIfNoEntry: false, bigint: true });
    return s?.isFile() ? `${s.dev}:${s.ino}:${s.birthtimeNs}` : undefined;
  };
  const putBack = (held: string, p: string) => {
    const full = at(p);
    if (unavailable(p)) throw new Changed(p);
    // A new draft or a finished rename takes precedence. Link only into a
    // free name, even if Finder writes between the check and the link.
    try {
      mkdirSync(dirname(full), { recursive: true });
      empty(full);
      if (!linkIfFree(held, full)) return;
      if (relative(lib.root, realpathSync(full)) !== p) return identity(held);
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code !== "EEXIST" && code !== "ENOTDIR") throw e;
    }
  };
  const prune = (full: string) => {
    // Remove only the empty directories this removal left behind.
    for (let d = dirname(full); d !== lib.root && d.startsWith(lib.root) && existsSync(d) && !readdirSync(d).length; d = dirname(d)) rmdirSync(d);
  };
  // One folder per sync, named by when it ran, in what never syncs.
  const aside = join(lib.root, ".ore", "conflicts", new Date().toISOString().replace(/[:.]/g, "-"));
  // An editor can keep writing through the original file handle after the rename.
  // Keep the file itself, so further writes through that handle still reach the copy.
  const keepEdit = (held: string, p: string, saved?: (path: string) => void) => {
    const copy = join(aside + "-" + crypto.randomUUID(), p);
    mkdirSync(dirname(copy), { recursive: true });
    if (!linkIfFree(held, copy)) throw new Changed(p);
    saved?.(relative(lib.root, copy));
  };
  return {
    keep: async (p, bytes) => {
      at(p);
      onDisk(p, () => writeAtomic(join(aside, p), bytes));
    },
    async list() {
      const out: string[] = [];
      walk(lib.root, out);
      // An offloaded directory hides its children. They did not disappear from the other device.
      return offloaded.size ? [...new Set([...out, ...known.filter(away)])] : out;
    },
    read: async (p) => {
      const full = at(p);
      if (onDisk(p, () => unavailable(p, true))) throw new Away(p);
      return onDisk(p, () => now(full));
    },
    write: (p, bytes, before) =>
      withLock(paths.lock(lib), () => {
        const full = unchanged(p, before);
        onDisk(p, () => {
          if (before !== null) writeAtomic(full, bytes);
          else {
            // The old spelling can remain when an unrelated local file
            // still needs that folder. A write would be listed under the
            // wrong name and sent back as a second rename.
            let parent = dirname(full);
            while (parent !== lib.root && !existsSync(parent)) parent = dirname(parent);
            if (parent !== lib.root && relative(lib.root, realpathSync(parent)) !== relative(lib.root, parent)) {
              throw new BlockedPath(`Ore Sync is waiting for “${p}”. Give the two folders distinct names to sync both.`);
            }
            if (!createAtomic(full, bytes)) throw new Changed(p);
          }
        });
      }),
    remove: (p, before) =>
      withLock(paths.lock(lib), () => {
        const full = unchanged(p, before);
        if (existsSync(full)) onDisk(p, () => unlinkSync(full));
        prune(full);
      }),
    retained: (p, expected) => !unavailable(p) && identity(at(p)) === expected,
    async resumeMoves(state, saved) {
      const local = join(lib.root, ".ore");
      if (!existsSync(local)) return;
      for (const name of readdirSync(local)) {
        const id = /^\.move-([\w-]{43})\.[\da-f-]+\.tmp$/.exec(name)?.[1];
        const old = id && state.files[id];
        if (!old || !old.hash || !plain(old.path)) continue;
        const held = join(local, name);
        await withLock(paths.lock(lib), async () => {
          if (!lstatSync(held, { throwIfNoEntry: false })?.isFile()) return;
          if (await hashOf(new Uint8Array(readFileSync(held))) !== old.hash) {
            keepEdit(held, old.path, saved);
          } else {
            const restored = putBack(held, old.path);
            if (restored) old.retained = restored;
          }
          unlinkSync(held);
        });
      }
    },
    displace: (p, before, id, saved) =>
      withLock(paths.lock(lib), () => {
        const full = unchanged(p, before);
        if (!/^[\w-]{43}$/.test(id)) throw new Changed(p);
        const held = join(lib.root, ".ore", `.move-${id}.${crypto.randomUUID()}.tmp`);
        const finish = (landed: boolean) => {
          const restored = landed ? undefined : putBack(held, p);
          if (!same(now(held), before) && (landed || identity(full) !== identity(held))) keepEdit(held, p, saved);
          unlinkSync(held);
          return restored;
        };
        renameSync(full, held);
        try { prune(full); }
        catch (e) { finish(false); throw e; }
        return (landed) => withLock(paths.lock(lib), () => finish(landed));
      }),
  };
}
