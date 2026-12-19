import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, utimesSync } from "node:fs";
import { basename, join } from "node:path";
import { deviceName, realNow, requireLocal, sha256, writeAtomic } from "./fsutil.ts";
import { nowIso, ulid } from "./ids.ts";
import { paths, type Library } from "./library.ts";

// A link added on a device waits in inbox/ as `<id>.link.json` until a device imports it (D223, D227).
// The device that captured it goes first: another one leaves it alone for a few minutes, so the two don't
// both import it while iCloud is still carrying the news, and takes it at once when the first one couldn't.

/** A link, or a file (`file`, with the name it had), waiting to be imported. */
export interface QueuedLink {
  id: string;
  /** The link; a file's name for a file, so every list has one thing to show. */
  url: string;
  /** A file's place under inbox/ (`<id>/<name>`): it waits beside its item, and iCloud carries both. */
  file?: string;
  skills: string[];
  added: string;
  device: string;
  /** Why the last device to try couldn't import it; it is tried again on the next import. */
  error?: string;
}

const LINK = ".link.json";
const FILE = ".file.json";
const SUFFIX = /\.(link|file)\.json$/;
const item = (lib: Library, l: Pick<QueuedLink, "id" | "file">) => join(paths.inbox(lib), `${l.id}${l.file ? FILE : LINK}`);
/** A file's place that would leave inbox/: only whole `.` and `..` parts, since a name may hold dots ("a..b.pdf"). */
export const strays = (file: string) => file.split(/[\\/]/).some((part) => !part || part === "." || part === "..");
const find = (lib: Library, id: string) => [LINK, FILE].map((x) => join(paths.inbox(lib), `${id}${x}`)).find((f) => existsSync(f));

export function queueLink(lib: Library, url: string, skills: string[] = []): QueuedLink {
  // A link shared without its scheme ("example.com/a") gets https://, as Raindrop does.
  const t = url.trim();
  const u = /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`;
  if (!/^https?:\/\/[^\s/]+\.[^\s.]+\S*$/i.test(u)) throw new Error("That isn’t a link: paste one that starts with https://");
  const link: QueuedLink = { id: ulid(), url: u, skills, added: nowIso(), device: deviceName() };
  mkdirSync(paths.inbox(lib), { recursive: true });
  writeAtomic(item(lib, link), JSON.stringify(link, null, 2) + "\n");
  return link;
}

/** A file picked or shared on a device (a PDF, a book, a photo): copied under inbox/ with its own name, which
 *  titles the source, and its item written last, so no device sees the item before the file. */
export function queueFile(lib: Library, path: string, skills: string[] = [], name = basename(path)): QueuedLink {
  if (!existsSync(path)) throw new Error(`There’s no file at ${path}.`);
  const id = ulid();
  const safe = name.replace(/[\/\\:\0]/g, "-").replace(/^\.+/, "") || "file";
  mkdirSync(join(paths.inbox(lib), id), { recursive: true });
  copyFileSync(path, join(paths.inbox(lib), id, safe));
  const q: QueuedLink = { id, url: safe, file: `${id}/${safe}`, skills, added: nowIso(), device: deviceName() };
  writeAtomic(item(lib, q), JSON.stringify(q, null, 2) + "\n");
  return q;
}

/** What is waiting, oldest first. An item that doesn't parse (a half-synced copy) is skipped, and so is a
 *  file's item whose file iCloud hasn't brought yet. */
export function queuedLinks(lib: Library): QueuedLink[] {
  if (!existsSync(paths.inbox(lib))) return [];
  const out: QueuedLink[] = [];
  for (const name of readdirSync(paths.inbox(lib)).sort()) {
    if (!SUFFIX.test(name) || name.startsWith(".")) continue;
    try {
      const l = JSON.parse(readFileSync(join(paths.inbox(lib), name), "utf8")) as QueuedLink;
      const isFile = name.endsWith(FILE);
      if (isFile ? typeof l.file !== "string" || strays(l.file) || !existsSync(join(paths.inbox(lib), l.file)) : typeof l.url !== "string") continue;
      // The id is the item's name, so a synced copy ("<id> 2") is its own entry, removable on its own.
      out.push({ ...l, id: name.replace(SUFFIX, ""), url: typeof l.url === "string" ? l.url : basename(l.file!), skills: Array.isArray(l.skills) ? l.skills : [] });
    } catch {}
  }
  return out;
}

export function removeQueuedLink(lib: Library, id: string, keepForUndo = false): void {
  const f = find(lib, id);
  if (!f) throw new Error(`no link ${id} waiting`);
  pruneRemoved(lib);
  if (keepForUndo) {
    // Only the descriptor leaves the queue, for an Undo to put back as it was. Its attachment stays in place, even
    // when this device hasn't downloaded it: Undo must not need the share extension's temporary original.
    mkdirSync(removedDir(lib), { recursive: true });
    const kept = join(removedDir(lib), basename(f));
    renameSync(f, kept);
    // Its day starts now, not when it was queued.
    const now = new Date();
    utimesSync(kept, now, now);
    return;
  }
  // A file's folder goes with it: named by the id it was saved under, which a synced copy's name isn't.
  let dir: string | undefined;
  try {
    const at = (JSON.parse(readFileSync(f, "utf8")) as QueuedLink).file?.split("/")[0];
    if (f.endsWith(FILE) && at && at !== ".." && at !== ".") dir = join(paths.inbox(lib), at);
  } catch {}
  unlinkSync(f);
  if (dir && !fileDirInUse(lib, dir)) rmSync(dir, { recursive: true, force: true });
}

/** Whether a waiting or removed-for-Undo entry still names a file in this folder: synced copies of one entry share
 *  it. Read from the entries themselves, since queuedLinks leaves out a file that hasn't arrived; one that doesn't
 *  parse (half-synced) may own the bytes, so they stay until it reads. */
function fileDirInUse(lib: Library, dir: string): boolean {
  for (const folder of [paths.inbox(lib), removedDir(lib)]) {
    if (!existsSync(folder)) continue;
    for (const name of readdirSync(folder).filter((n) => n.endsWith(FILE))) {
      try {
        const file = (JSON.parse(readFileSync(join(folder, name), "utf8")) as QueuedLink).file;
        if (file && join(paths.inbox(lib), file.split("/")[0]!) === dir) return true;
      } catch {
        return true;
      }
    }
  }
  return false;
}

/** Where a removed entry waits for an Undo, kept a day: the Undo history doesn't outlive the app. */
const removedDir = (lib: Library) => join(paths.inbox(lib), "removed");
export const KEEP_REMOVED_MS = 24 * 3600_000;

/** Drops removed entries older than a day, with a file's attachment folder. */
function pruneRemoved(lib: Library, now = realNow()) {
  if (!existsSync(removedDir(lib))) return;
  for (const name of readdirSync(removedDir(lib))) {
    const f = join(removedDir(lib), name);
    try {
      if (now - statSync(f).mtimeMs < KEEP_REMOVED_MS) continue;
      let file: string | undefined;
      try {
        file = (JSON.parse(readFileSync(f, "utf8")) as QueuedLink).file;
      } catch {}
      rmSync(f, { force: true });
      const dir = file && !strays(file) ? join(paths.inbox(lib), file.split("/")[0]!) : undefined;
      if (dir && !fileDirInUse(lib, dir)) rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
}

/** Restore the exact descriptor, including its id, file, skills and capture device. */
export function restoreQueuedLink(lib: Library, id: string): void {
  if (strays(id) || /[\\/]/.test(id)) throw new Error("Not an inbox id");
  if (find(lib, id)) throw new Error(`${id} is already waiting`);
  const f = [LINK, FILE].map((suffix) => join(removedDir(lib), `${id}${suffix}`)).find((p) => existsSync(p));
  if (!f) throw new Error(`no removed link ${id}`);
  renameSync(f, join(paths.inbox(lib), basename(f)));
}

// A later retry can change the error. Only the capture itself identifies the link Undo owns.
const captureKey = (l: QueuedLink) => sha256(JSON.stringify([l.url, l.file, l.skills, l.added, l.device]));

/** Pause or resume automatic retries without touching a replacement or a completed import. */
export function moveQueuedRetry(lib: Library, id: string, key: string, restore: boolean) {
  if (strays(id) || /[\\/]/.test(id)) throw new Error("Not an inbox id");
  const waiting = join(paths.inbox(lib), id + LINK);
  const paused = join(removedDir(lib), id + LINK);
  const file = restore ? paused : waiting;
  requireLocal(file);
  if (!existsSync(file) || captureKey(JSON.parse(readFileSync(file, "utf8"))) !== key) return false;
  requireLocal(restore ? waiting : paused);
  if (restore) {
    if (find(lib, id)) return false;
    restoreQueuedLink(lib, id);
  } else {
    if (existsSync(paused)) throw new Error("Another share is already waiting for Undo.");
    removeQueuedLink(lib, id, true);
  }
  return true;
}

/** How long another device's link is left for that device to import itself. */
export const THEIRS_FIRST_MS = 5 * 60_000;

/** Whether this device imports the link now: its own always; another device's once that one has failed,
 *  or has had its few minutes (its app may never have opened: a link shared from Safari). */
export function mine(l: QueuedLink, now = Date.now(), device = deviceName()): boolean {
  if (l.device === device || l.error) return true;
  const at = Date.parse(l.added);
  return Number.isNaN(at) || now - at >= THEIRS_FIRST_MS;
}

/** Imports each waiting link that is this device's to import (`mine`) with `add`, the whole import. A link that fails keeps its reason for the phone
 *  to show and is tried again next time (the Mac may just have been offline); `failed` lists only new reasons, so
 *  the same failure isn't announced on every import. `errors` includes every failed attempt this time,
 *  including unchanged reasons: notification deduplication must not turn a failed retry into success. */
export async function importQueued<T extends { id: string; title: string; retry?: string }>(lib: Library, add: (input: string, skills: string[], capture: QueuedLink) => Promise<T>, now = Date.now(), phone?: {
  turn: <R>(f: () => Promise<R>) => Promise<R>;
  prepare: (input: string, capture: QueuedLink) => Promise<() => Promise<T>>;
}) {
  // `inbox` is the waiting item's own id: the share card asks the app to open what that item became.
  const added: (T & { url: string; inbox: string; retryCapture?: { id: string; key: string } })[] = [];
  const failed: (QueuedLink & { error: string })[] = [];
  const errors: typeof failed = [];
  const turn = phone?.turn ?? (async <R>(f: () => Promise<R>) => f());
  const waiting = await turn(async () => queuedLinks(lib));
  for (const l of waiting) {
    if (!mine(l, now)) continue;
    // F1081: the network wait owns no turn. Both outcomes rejoin the same queue as
    // edits, and check for a removal (including one from sync) before writing.
    const input = l.file ? join(paths.inbox(lib), l.file) : l.url;
    const prepared = phone
      ? await phone.prepare(input, l).catch((e: unknown) => async (): Promise<T> => { throw e; })
      : undefined;
    await turn(async () => {
      if (!existsSync(item(lib, l))) return;
      const wait = (error: string) => {
        if (!existsSync(item(lib, l))) return;
        errors.push({ ...l, error });
        if (error === l.error) return;
        writeAtomic(item(lib, l), JSON.stringify({ ...l, error }, null, 2) + "\n");
        failed.push({ ...l, error });
      };
      let got: T;
      try {
        got = prepared ? await prepared() : await add(input, l.skills, l);
      } catch (e) {
        return wait(e instanceof Error ? e.message : String(e));
      }
      // A course can make real changes and still need a retry. Keep both the receipt and the link.
      if (got.retry) wait(got.retry);
      else try {
        removeQueuedLink(lib, l.id);
      } catch {}
      added.push({ ...got, url: l.url, inbox: l.id, ...(got.retry && { retryCapture: { id: l.id, key: captureKey(l) } }) });
    });
  }
  return { added, failed, errors };
}
