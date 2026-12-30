import { spawn } from "node:child_process";
import fs, { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { writeAtomic } from "../fsutil.ts";
import { paths, type Library } from "../library.ts";
import { withLock } from "../lock.ts";
import { Away, BlockedPath, Changed, LIBRARY_GONE, synced, type Files } from "./client.ts";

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

/** Which file or folder stands at a path, whatever it is called or holds; undefined when none does. */
function identityIfHere(path: string) {
  const s = lstatSync(path, { bigint: true, throwIfNoEntry: false });
  return s && [s.dev, s.ino, s.birthtimeNs].join(":");
}
export function identity(path: string) {
  const id = identityIfHere(path);
  if (!id) throw new Error(`“${path}” isn’t there.`);
  return id;
}

const SETTINGS = "skills.yaml"; // Every save makes it a new file.

/** Settings, sources, exercises, reviews, session times and skill notes. Ore never removes these, and its deletes
 *  leave the folders standing, empty: one that is gone was moved or lost. */
const OWN = [SETTINGS, "items", "cards", "reviews", "sessions", "skills"];

export function folderFiles(lib: Library, known: string[] = []): Files {
  if (lstatSync(join(lib.root, ".ore"), { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error("Check the .ore folder in your library. Ore Sync can’t use a link for its lock.");
  // The main folders this sync began with, before the slow look for offloaded files. An empty one made in a lost one's
  // place has the name only.
  const began = new Map<string, string>();
  const missing = new Set<string>();
  for (const top of OWN) {
    if (top === SETTINGS) continue;
    const full = join(lib.root, top);
    // A plain file by that name is no main folder, and each save makes it another.
    const id = lstatSync(full, { throwIfNoEntry: false })?.isFile() ? undefined : identityIfHere(full);
    if (id) began.set(top, id);
    else if (!existsSync(standIn(join(lib.root, top)))) missing.add(top);
  }
  // Where the disk reads Cards/ and cards/ as one folder, as a Mac's does, a path under either is in the main one.
  const folds = [...began].some(([top, id]) => existsSync(join(lib.root, top.toUpperCase())) && identity(join(lib.root, top.toUpperCase())) === id);
  const spelled = (p: string) => (folds ? p.toUpperCase().toLowerCase() : p); // Upper first: it also turns ſ into s.
  const topOf = (p: string) => (p.includes("/") ? spelled(p).split("/")[0]! : spelled(p) === SETTINGS ? SETTINGS : "");
  const offloaded = dataless(lib.root, "sync");
  if (offloaded.has("")) throw new Error("Download your library folder in Finder, then try syncing again.");
  const away = (path: string) => {
    if (!offloaded.size) return false;
    for (let p = path; dirname(p) !== p; p = dirname(p)) if (offloaded.has(p)) return true;
    return false;
  };
  // Asked of a file's own folder and the settings before every read and write, so a pull never makes a lost folder again
  // and its files then pass for deleted, and of all of them before sync looks for deletes.
  const had = new Set(known.map(topOf));
  // One that should be here and wasn't: whatever is made in its place since is another.
  for (const top of had) if (missing.has(top)) began.set(top, "");
  // A file read or written now is known from now on: a first pull that finds the same file here takes it without a write.
  const seen = new Set(known);
  // The folder a path is in, when this sync made it itself.
  const made = (p: string) => {
    const top = topOf(p);
    if (OWN.includes(top) && top !== SETTINGS && !began.has(top)) began.set(top, identity(join(lib.root, top)));
  };
  const see = (p: string) => {
    seen.add(p);
    had.add(topOf(p));
    made(p);
  };
  const whole = (tops = OWN) => {
    for (const top of tops) {
      if (!OWN.includes(top)) continue;
      const full = join(lib.root, top);
      const id = identityIfHere(full);
      if (id ? began.has(top) && began.get(top) !== id : (had.has(top) || began.has(top)) && !away(top) && !existsSync(standIn(full))) throw new Error(LIBRARY_GONE);
    }
  };
  const at = (p: string) => {
    whole([SETTINGS, topOf(p)]);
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
  // Finder can leave a stand-in beside a readable file. Which of them is his is not known: this file waits.
  const alone = (p: string) => {
    if (existsSync(standIn(join(lib.root, p)))) throw new BlockedPath(`Ore Sync is waiting for “${p}”. Download it in Finder, then try again.`);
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
  // One folder per sync, named by when it ran, in what never syncs.
  const aside = join(lib.root, ".ore", "conflicts", new Date().toISOString().replace(/[:.]/g, "-"));
  return {
    keep: async (p, bytes) => {
      at(p);
      alone(p);
      onDisk(p, () => writeAtomic(join(aside, p), bytes));
    },
    async list() {
      const out: string[] = [];
      // Before and after each look: a folder put back while the rest is being listed was listed without its files.
      whole();
      walk(lib.root, out);
      whole();
      // One the walk missed that is there after all isn't gone: its folder went and came back meanwhile. A name he only
      // respelled (Notes.md to notes.md) also still opens on a Mac, but it is a file already listed.
      const listed = new Set(out);
      const missed = [...seen].filter((p) => !listed.has(p) && !away(p) && existsSync(join(lib.root, p)) && lstatSync(join(lib.root, p)).isFile());
      const ids = missed.length ? new Set(out.map((p) => join(lib.root, p)).filter((full) => existsSync(full)).map(identity)) : listed;
      out.push(...missed.filter((p) => !ids.has(identity(join(lib.root, p)))));
      whole();
      // An offloaded directory hides its children. They did not disappear from the other device.
      return offloaded.size ? [...new Set([...out, ...[...seen].filter(away)])] : out;
    },
    read: async (p) => {
      const full = at(p);
      if (onDisk(p, () => unavailable(p, true))) throw new Away(p);
      const bytes = onDisk(p, () => now(full));
      if (bytes) see(p);
      return bytes;
    },
    write: (p, bytes, before) =>
      withLock(paths.lock(lib), () => {
        const full = unchanged(p, before);
        // Written beside its place first, then its folder and the file are looked at again: a folder swapped meanwhile has
        // no such file to rename, so nothing ever lands in another one. The name is short, so one of 255 characters fits.
        const staged = join(dirname(full), `.ore.${process.pid}.${Date.now()}.tmp`);
        try {
          onDisk(p, () => mkdirSync(dirname(full), { recursive: true }));
          made(p); // Known while it is still empty.
          onDisk(p, () => writeFileSync(staged, bytes));
          unchanged(p, before);
          alone(p);
          // An editor or an agent takes no lock: a new file takes its name only while it is free. The library's lock needs
          // hard links already (lock.ts).
          onDisk(p, () => (before ? renameSync(staged, full) : fs.linkSync(staged, full)));
        } catch (e) {
          const { code, syscall } = e as NodeJS.ErrnoException;
          throw code === "EEXIST" && syscall === "link" ? new Changed(p) : e;
        } finally {
          if (existsSync(staged)) rmSync(staged); // A path too long for the disk can't be removed either.
        }
        see(p);
      }),
    remove: (p, before) =>
      withLock(paths.lock(lib), () => {
        const full = unchanged(p, before);
        if (existsSync(full)) onDisk(p, () => unlinkSync(full));
        // Folders the delete left empty go too, as on the device it came from.
        for (let d = dirname(full); d !== lib.root && d.startsWith(lib.root) && !OWN.includes(spelled(relative(lib.root, d))) && existsSync(d) && !readdirSync(d).length; d = dirname(d)) rmdirSync(d);
      }),
  };
}
