import { closeSync, constants, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, readlinkSync, realpathSync, renameSync, symlinkSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { openLibrary, paths, retiredMark } from "../library.ts";
import { missingDocument } from "../items.ts";
import { withLock } from "../lock.ts";
import { writeAtomic } from "../fsutil.ts";
import { dataless } from "./folder.ts";

// Keep the public path for agents, the Mac shell, the watch and the sync cursor. The only switch is a rename
// over D222's symlink. Never rename, replace, merge into, or delete either library directory.
const original = () => join(homedir(), "Library/Mobile Documents/iCloud~com~tylerpoelking~ore/Documents");
const copies = () => join(homedir(), "Ore Libraries");
function identity(path: string) {
  const s = lstatSync(path, { bigint: true });
  return [s.dev, s.ino, s.birthtimeNs].join(":");
}
const past = (id: string) => id.slice(id.indexOf(":"));
/** Whether this is the folder or link a receipt recorded. The disk's number is left out: macOS hands it out as disks
 *  mount, so a restart can change it, and the receipt then refused the library it had named for good. */
const same = (path: string, saved: string) => past(identity(path)) === past(saved);

// The receipt sits with this Mac's sync state, outside both libraries. A name alone never proves a directory
// is the verified copy. If the process died just before rename, only the original link may retry the move.
export function linkedFolder(root: string, receipt: string): "icloud" | "local" | undefined {
  if (root !== join(homedir(), "Ore")) return;
  const target = existsSync(root) && lstatSync(root).isSymbolicLink() ? resolve(homedir(), readlinkSync(root)) : undefined;
  if (existsSync(receipt)) {
    try {
      const saved = JSON.parse(readFileSync(receipt, "utf8"));
      if (target === original() && same(root, saved.before)) return "icloud";
      // A restore (Time Machine, a new Mac) gives the same folder a new inode (F2166): once the move is complete,
      // the id written inside it then, at the receipt's own path, decides. Never while a move is pending.
      if (target && dirname(target) === copies() && target === saved.local && realpathSync(root) === target) {
        const id = !saved.before && saved.id && idOf(target);
        if (id ? id === saved.id : same(target, saved.directory) && (!saved.before || same(root, saved.pending))) return "local";
      }
    } catch { /* A bad receipt never authorizes a different folder. */ }
    throw new Error("Ore can’t find the verified local library. Restore the ~/Ore link to its original local folder before syncing.");
  }
  if (target === original()) return "icloud";
  if (target?.startsWith(copies() + "/")) throw new Error("Ore can’t verify this local folder. Restore its sync settings and try again.");
}

const idFile = (local: string) => join(local, ".ore", "library-id");
/** The id a library holds: none when the file is missing or empty. One that can't be read, or is reached through a link,
 *  proves nothing and is never written over, so this throws and the library is refused. */
function idOf(local: string) {
  const [dir, file] = [dirname(idFile(local)), idFile(local)].map((p) => lstatSync(p, { throwIfNoEntry: false }));
  if ((dir && !dir.isDirectory()) || (file && !file.isFile())) throw new Error("The library's id isn't a plain file.");
  return (file && readFileSync(idFile(local), "utf8")) || undefined;
}
/** Gives a completed move its id, in the library's own unsynced folder and in the receipt, while the proof it
 *  was made with still holds. A refused write changes nothing: the next move or sync tries again. */
function adopt(root: string, receipt: string) {
  try {
    const saved = JSON.parse(readFileSync(receipt, "utf8"));
    if (saved.before || linkedFolder(root, receipt) !== "local") return;
    const own = idOf(saved.local);
    if (own && own === saved.id && same(saved.local, saved.directory)) return;
    const id = own ?? saved.id ?? crypto.randomUUID();
    writeAtomic(idFile(saved.local), id);
    writeAtomic(receipt, JSON.stringify({ local: saved.local, directory: identity(saved.local), id }));
  } catch { /* no receipt, or nothing to prove */ }
}

function downloaded(root: string) {
  if (dataless(root).size) throw new Error("Some library files are only in iCloud. Choose Download Now in Finder, wait for it to finish and try again.");
}

const changed = () => new Error("Your library changed during the copy. Let it finish syncing, then try again.");
const buffer = new Uint8Array(256 * 1024);
function digest(path: string) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const hash = new Bun.CryptoHasher("sha256");
    for (let n; (n = readSync(fd, buffer, 0, buffer.length, null));) hash.update(buffer.subarray(0, n));
    return hash.digest("hex");
  } finally { closeSync(fd); }
}

// A cheap inventory before creating a destination finds placeholders and unsupported entries anywhere.
// Repeat it at the switch to catch a write to an early file while later files were still being hashed.
function inventory(root: string, mode: "scan" | "hash" | { copyTo: string }) {
  const names: string[] = [];
  const stamps: string[] = [];
  const hashes: string[] = [];
  const files = new Set<string>();
  function walk(dir: string) {
    for (const name of readdirSync(join(root, dir)).sort()) {
      const path = join(dir, name);
      if (/^\..+\.icloud$/i.test(name)) throw new Error(`Download ${path} from iCloud in Finder, then try again.`);
      const source = join(root, path);
      const target = typeof mode === "object" && join(mode.copyTo, path);
      const stat = lstatSync(source, { bigint: true });
      // Both of these locks are held here. The disposable index must be rebuilt from the new files,
      // not copied while SQLite has it open. Keep Feed and all the other per-device data.
      if (stat.isFile() && (path === ".ore/lock" || path === ".ore/snapshot.lock" || /^\.index\/library\.sqlite(?:-wal|-shm|-journal)?$/.test(path))) continue;
      if (stat.isDirectory()) {
        if (/^items\/[^./][^/]*\/[^./][^/]*$/.test(path) && missingDocument(source)) {
          throw new Error(`${path}/doc.md is missing. Finish downloading your library or run ore doctor before trying again.`);
        }
        if (path !== ".index") names.push(path + "/"); // doctor creates the directory if it didn't exist
        if (target) mkdirSync(target, { mode: 0o700 });
        walk(path);
      } else if (stat.isFile()) {
        names.push(path);
        stamps.push([stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(":"));
        if (mode !== "scan") hashes.push(digest(source));
        if (target) copyFileSync(source, target, constants.COPYFILE_EXCL);
        files.add(path);
      } else if (stat.isSymbolicLink() && path === "CLAUDE.md" && readlinkSync(source) === "AGENTS.md") {
        names.push(path + " -> AGENTS.md");
        if (target) symlinkSync("AGENTS.md", target);
      } else {
        throw new Error("Ore can’t copy " + path + ". Check the link or file in Finder and try again.");
      }
    }
  }
  walk("");
  return { files, proof: JSON.stringify([names, hashes]), stamp: JSON.stringify([names, stamps]) };
}

// The link rename commits the switch. Its full receipt already proves the
// destination, so a refused cleanup may wait as long as that proof still holds.
function finishReceipt(root: string, receipt: string, local: string, directory: string) {
  try { writeAtomic(receipt, JSON.stringify({ local, directory })); }
  catch (e) { if (linkedFolder(root, receipt) !== "local") throw e; }
}

// Once ~/Ore is the verified local copy, the iCloud original says so, so nothing opens it as the live library
// again (D435). Written last and only there; a refused write (iCloud gone, read-only) changes nothing else.
function retire(local: string) {
  try {
    if (existsSync(join(original(), ".ore")) && !existsSync(retiredMark(original()))) {
      writeAtomic(retiredMark(original()), JSON.stringify({ movedTo: local, at: new Date().toISOString() }));
    }
  } catch { /* the next move or sync tries again */ }
}

/** What a completed move still owes, at once or at the next sync of a Mac an older Ore moved or a crash stopped: its
 *  receipt finished, the iCloud original marked retired, and the library's id (F2166). Answers the library's folder. */
export function settle(root: string, receipt: string): string {
  const saved = JSON.parse(readFileSync(receipt, "utf8"));
  if (saved.before) finishReceipt(root, receipt, saved.local, saved.directory);
  retire(saved.local);
  adopt(root, receipt);
  return saved.local;
}

export async function copyLocal(root: string, known: string[], receipt: string) {
  const folder = linkedFolder(root, receipt);
  if (folder === "local") {
    // The switch may have completed just before the process died. Finish the receipt without copying again.
    return { local: settle(root, receipt), original: original() };
  }
  if (folder !== "icloud" || realpathSync(root) !== original()) {
    throw new Error("Only the ~/Ore link to Ore’s iCloud Drive folder can be switched. Check the folder in Finder.");
  }
  // Use the original's real path for lock release, even after the link changes.
  const previous = identity(root);
  const settings = realpathSync(dirname(receipt));
  if (settings === original() || settings.startsWith(original() + "/")) throw new Error("Keep the Mac’s sync settings outside your library. Check ORE_SYNC_HOME.");
  downloaded(original());
  const lib = openLibrary(original());
  for (const dir of [".ore", ".git", "items", "cards", "reviews", "sessions"]) {
    const path = join(lib.root, dir);
    if (!existsSync(path) || !lstatSync(path).isDirectory()) throw new Error(`Check ${dir} in your library. Download or restore that folder before switching.`);
  }
  return withLock(join(lib.root, ".ore/snapshot.lock"), () => withLock(paths.lock(lib), async () => {
    const source = inventory(lib.root, "scan");
    const missing = known.find((p) => !source.files.has(p));
    if (missing) throw new Error(`The last sync included ${missing}, now missing. Download or restore it first. If you removed it on purpose, sync that change before switching.`);
    mkdirSync(copies(), { recursive: true, mode: 0o700 });
    if (realpathSync(copies()) !== copies()) throw new Error("Ore Libraries must be a local folder. Check it in Finder.");
    const local = mkdtempSync(join(copies(), "Mac-"));
    const directory = identity(local);
    const before = inventory(lib.root, { copyTo: local });
    const { doctor } = await import("../doctor.ts");
    const report = await doctor(openLibrary(local));
    const problem = report.issues.find((i) => i.level === "error" || i.code === "incomplete");
    if (problem) throw new Error(`Check ${problem.path} with ore doctor before switching. ${problem.message}`);
    downloaded(lib.root);
    const copied = inventory(local, "hash");
    if (copied.proof !== before.proof) throw new Error("Ore couldn’t verify the local copy. Check the disk and try again.");
    if (inventory(lib.root, "hash").proof !== before.proof || linkedFolder(root, receipt) !== "icloud" || realpathSync(root) !== lib.root) throw changed();
    const link = join(copies(), ".ore-link-" + crypto.randomUUID());
    symlinkSync(local, link);
    try {
      // Until the rename is recorded as complete, only these two exact links count (F1652).
      const pending = identity(link);
      writeAtomic(receipt, JSON.stringify({ before: previous, pending, local, directory }));
      if (inventory(local, "scan").stamp !== copied.stamp || inventory(lib.root, "scan").stamp !== source.stamp) throw changed();
      if (identity(root) !== previous || realpathSync(root) !== lib.root || identity(local) !== directory || identity(link) !== pending || realpathSync(link) !== local) throw changed();
      renameSync(link, root);
    } catch (e) {
      try { if (readlinkSync(link) === local) unlinkSync(link); } catch { /* The temporary link was replaced. */ }
      throw e;
    }
    settle(root, receipt);
    return { local, original: lib.root, files: before.files.size };
  }));
}
