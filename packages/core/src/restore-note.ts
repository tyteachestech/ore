import { lstatSync, readFileSync, readdirSync, realpathSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { createAtomic } from "./create-atomic.ts";
import { requireLocal, sha256 } from "./fsutil.ts";
import { paths, type Library } from "./library.ts";
import { historyPaused, snapshot } from "./history.ts";
import { tryWithLock } from "./lock.ts";

// Local history only. A preview never stages a change, checks out a tree or refreshes a library.
// Git treats even a quoted name as a pattern unless told otherwise (F-new-local-history-pattern).
function git(lib: Library, ...args: string[]) {
  const result = Bun.spawnSync(["git", "--literal-pathspecs", ...args], { cwd: lib.root, stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error("Ore couldn't read this snapshot. Check the version in local history.");
  return result.stdout;
}

function text(bytes: Uint8Array): string {
  // Preserve line endings, the UTF-8 signature and the distinction between an empty note and an absent one.
  if (!bytes.includes(0)) {
    try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { /* not a UTF-8 note */ }
  }
  throw new Error("Choose one UTF-8 text file from local history.");
}

function saved(lib: Library, revision: string, path: string): string {
  const entry = git(lib, "ls-tree", "-z", "--full-tree", revision, "--", path).toString();
  const match = /^100(644|755) blob ([a-f0-9]+)\t/.exec(entry);
  if (!match || entry.slice(match[0].length) !== path + "\0") throw new Error("This snapshot doesn't contain that exact file. Check the path and version.");
  return text(git(lib, "cat-file", "blob", match[2]!));
}

// A previously deleted note may now be a directory or another spelling of an existing file.
function current(lib: Library, path: string): string | null {
  let dir = lib.root;
  const parts = path.split("/");
  for (const [i, part] of parts.entries()) {
    const file = join(dir, part);
    requireLocal(file);
    const entry = lstatSync(file, { throwIfNoEntry: false });
    if (!entry) return null;
    const last = i === parts.length - 1;
    if (!readdirSync(dir).includes(part) || !(last ? entry.isFile() : entry.isDirectory())) {
      throw new Error("The path now names a different file, folder or link. Check the spelling and choose one regular file.");
    }
    if (last) return text(readFileSync(file));
    dir = file;
  }
  return null;
}

export function previewNote(lib: Library, id: string, path: string) {
  if (!/^[a-f0-9]{7,64}$/i.test(id)) throw new Error("Choose a commit ID from this library’s history.");
  if (path.includes("\0") || path.split("/").some(part => !part || part === "." || part === ".." || /^\.(git|ore|index)$/i.test(part))) {
    throw new Error("Use the exact path of one note relative to the library folder.");
  }
  const root = realpathSync(lib.root);
  if (!lstatSync(join(root, ".git"), { throwIfNoEntry: false }) || git({ root }, "rev-parse", "--show-toplevel").toString() !== root + "\n") {
    throw new Error("This library has no local history.");
  }
  const revision = git({ root }, "rev-parse", "--verify", `${id}^{commit}`).toString().trim();
  const earlier = saved({ root }, revision, path);
  return compare({ root }, { path, revision, earlier });
}

function compare(lib: Library, { path, revision, earlier }: { path: string; revision: string; earlier: string }) {
  const now = current(lib, path);
  const preview = sha256(JSON.stringify([lib.root, revision, path, earlier, now]));
  return { state: "preview" as const, path, revision, earlier, current: now, preview };
}

type View = ReturnType<typeof previewNote>;
const changed = (view: View) => ({ ...view, state: "changed" as const, error: "The preview no longer matches. Compare both versions again before replacing the draft." });
// Even an unsuccessful attempt may have taken long enough for another editor to save.
function blocked(lib: Library, view: View) {
  const latest = compare(lib, view);
  if (latest.preview !== view.preview) return changed(latest);
  return { ...latest, state: "blocked" as const, error: "Ore couldn't protect the current draft. Nothing was replaced. Check local history and try again." };
}

// Same operation as the Mac app swap. The file displaced by an outside editor can still be
// checked after publication. There is no interval in which the note vanishes from sync.
function exchange(a: string, b: string): boolean {
  const { dlopen } = (Bun as typeof Bun & { FFI: typeof import("bun:ffi") }).FFI;
  const left = Buffer.from(a + "\0"), right = Buffer.from(b + "\0");
  if (process.platform === "darwin") {
    const dylib = dlopen("/usr/lib/libSystem.B.dylib", { renamex_np: { args: ["ptr", "ptr", "u32"], returns: "int" } });
    try { return dylib.symbols.renamex_np(left, right, 2 /* RENAME_SWAP */) === 0; }
    finally { dylib.close(); }
  }
  if (process.platform === "linux") {
    const libc = dlopen("libc.so.6", { renameat2: { args: ["int", "ptr", "int", "ptr", "u32"], returns: "int" } });
    try { return libc.symbols.renameat2(-100, left, -100, right, 2 /* RENAME_EXCHANGE */) === 0; }
    finally { libc.close(); }
  }
  return false;
}

function putBack(lib: Library, view: View, previous: string) {
  const file = join(lib.root, view.path);
  const copy = `.ore/recovery-${crypto.randomUUID()}.md`;
  const stage = join(lib.root, copy);
  if (!createAtomic(stage, Buffer.from(view.earlier), lstatSync(file).mode & 0o777)) return blocked(lib, view);
  let disposable = true;
  try {
    if (current(lib, view.path) !== view.current) return changed(compare(lib, view));
    if (!exchange(stage, file)) return blocked(lib, view);
    disposable = false;
    // After the swap the copy still receives saves through a handle opened on the old draft.
    if (!lstatSync(stage).isFile() || !readFileSync(stage).equals(Buffer.from(view.current!))) {
      if (current(lib, view.path) === view.earlier && exchange(stage, file)) {
        disposable = lstatSync(stage).isFile() && readFileSync(stage).equals(Buffer.from(view.earlier));
      }
      const result = changed(compare(lib, view));
      return disposable ? result : { ...result, copy, error: `Keep both copies. Check the other draft at ${copy} before continuing.` };
    }
    return { state: "restored" as const, path: view.path, revision: view.revision, previous, copy };
  } finally {
    if (disposable) unlinkSync(stage);
  }
}

// A history preview can help diagnose a problem in a log or a source. Replacing one of those
// with an earlier file would bypass its writer and discard newer reviews or annotations (D78).
function notePath(path: string) {
  if (path.split("/").some(part => part.startsWith("."))) return false;
  if (/^(items|skills)\//i.test(path)) return /^(items\/[^/]+\/[^/]+|skills\/.+)\/notes\.md$/.test(path);
  return /\.md$/i.test(path) && !/^(cards|reviews|sessions|topics|chats|inbox)\/|^(AGENTS|CLAUDE)\.md$/i.test(path);
}

export function restoreNote(library: Library, revision: string, path: string, receipt: string) {
  if (!notePath(path)) throw new Error("Choose a Markdown note to restore. Other files can be previewed only.");
  const lib = { root: realpathSync(library.root) };
  const view = previewNote(lib, revision, path);
  if (view.preview !== receipt) return changed(view);
  if (view.current === view.earlier) return { state: "unchanged" as const, path, revision: view.revision };
  if (!lstatSync(join(lib.root, ".ore"), { throwIfNoEntry: false })?.isDirectory() || historyPaused(lib)) return blocked(lib, view);
  if (view.current !== null) snapshot(lib, { force: true });
  // Same lock order as the library move. Snapshot is best effort. Check the file itself under both locks.
  return tryWithLock(join(lib.root, ".ore/snapshot.lock"), () => tryWithLock(paths.lock(lib), () => {
    const latest = previewNote(lib, view.revision, path);
    if (latest.preview !== receipt || realpathSync(library.root) !== lib.root) return changed(latest);
    if (historyPaused(lib)) return blocked(lib, latest);
    if (latest.current === null) {
      if (!lstatSync(dirname(join(lib.root, path)), { throwIfNoEntry: false })?.isDirectory()) {
        throw new Error("The note’s folder is missing. Bring back the folder before restoring this note.");
      }
      if (!createAtomic(join(lib.root, path), Buffer.from(latest.earlier))) return changed(compare(lib, latest));
      return { state: "restored" as const, path, revision: latest.revision, previous: null, copy: null };
    }
    const previous = git(lib, "rev-parse", "--verify", "HEAD").toString().trim();
    try {
      if (saved(lib, previous, path) !== latest.current) return blocked(lib, latest);
    } catch {
      return blocked(lib, latest);
    }
    return putBack(lib, latest, previous);
  })) ?? blocked(lib, view);
}
