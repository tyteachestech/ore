import { Away, Changed, type Files, type State } from "../../../../packages/core/src/sync/client";
import { openStore, stored } from "./device-store";
import { isUlid } from "../../../../packages/core/src/ids";
import { FRESH_MS, listed, PICTURE, recentScan } from "./scan-files";
import { answered, NoAnswer } from "./single-flight";

// node:fs for the core on iPhone. The core reads and writes files synchronously, and a web view has no
// synchronous file API, so the library's text files live in memory. On the phone they come from the app's
// own library folder (D435): loaded at launch, every write sent back to the folder, and what Ore Sync
// brought read in again when the app comes back (`mountDisk`). The e2e stand-in's folder is shared
// with the Mac (`local: false`, scripts/mock/phone-shell.ts). In a browser
// (the e2e journeys, `vite` at phone size) they come from a snapshot, kept in IndexedDB (`mount`).

/** `bytes`: a binary file (an image, a PDF) as written, so a rename or copy moves it whole. */
type Entry = { text: string; mtime: number; bytes?: Uint8Array; unread?: true };
const files = new Map<string, Entry>();
/** The snapshot's paths: only these need a tombstone when deleted. */
const shipped = new Set<string>();
const dirs = new Set<string>(["/"]);
/** Immediate children, maintained with file/folder membership: readdir never walks the library. */
const children = new Map<string, Map<string, boolean>>();

const parent = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";
function remember(p: string, directory: boolean) {
  const d = parent(p);
  let entries = children.get(d);
  if (!entries) children.set(d, entries = new Map());
  entries.set(p.slice(d === "/" ? 1 : d.length + 1), directory);
}
function forget(p: string) {
  const d = parent(p);
  children.get(d)?.delete(p.slice(d === "/" ? 1 : d.length + 1));
}
function setFile(p: string, e: Entry) {
  files.set(p, e);
  remember(p, dirs.has(p));
}
function deleteFile(p: string): boolean {
  const gone = files.delete(p);
  if (gone && !dirs.has(p)) forget(p);
  return gone;
}
function deleteDir(p: string) {
  dirs.delete(p);
  children.delete(p);
  if (files.has(p)) remember(p, false);
  else forget(p);
}
function addDirs(p: string) {
  for (let d = parent(p); !dirs.has(d); d = parent(d)) {
    dirs.add(d);
    remember(d, true);
  }
}
const err = (code: string, p: string) => Object.assign(new Error(`${code}: ${p}`), { code });

// ---- persistence: writes and deletes go to IndexedDB in the background, in order.

let db: IDBDatabase | null = null;
let chain: Promise<void> = Promise.resolve();
/** `e`: the file to keep, "tombstone" for a deleted snapshot file, null to forget the path. */
function persist(p: string, e: Entry | "tombstone" | null) {
  if (disk) {
    // Only downloaded posts are kept here. All other files go to the library's own folder.
    if (p !== disk.prefix + FEED) return p.startsWith(disk.prefix + "/") ? queue(p, e && e !== "tombstone" ? { text: e.text } : null) : undefined;
    p = disk.key;
  }
  if (!db) return;
  const connection = db;
  const write = chain.then(
    () =>
      new Promise<void>((done) => {
        // Done once the transaction has committed, not when the request answers: a reload in between drops the write.
        const tx = connection.transaction("files", "readwrite"), store = tx.objectStore("files");
        if (e === "tombstone") store.put(null, p);
        else if (e) store.put(e, p);
        else store.delete(p);
        tx.oncomplete = tx.onerror = tx.onabort = () => done();
      }),
  );
  chain = disk ? write.catch(() => {}) : write;
}
/** Wait for IndexedDB (browser files or the phone’s cached Feed). Native library writes have `flush`. */
export const saved = (): Promise<void> => chain;

/** Loads the shipped snapshot, then the writes made on this phone on top, kept across new builds. Until
 *  sync, a new build is the only way the Mac's changes arrive, so on a new snapshot each file the Mac
 *  changed (or added, or deleted) since the last one takes the Mac's version; every other phone write
 *  stays, and the phone's own logs (`*.iphone.jsonl`, D78) always do. */
export async function mount(listed: Record<string, string | null>, id: string) {
  const snapshot: Record<string, string> = {};
  for (const [p, text] of Object.entries(listed)) {
    addDirs(p);
    // A file the phone doesn't load (audio, a PDF): listed only, as the folder's listing names it.
    if (text === null) {
      setFile(p, { text: "", mtime: 0, unread: true });
      continue;
    }
    snapshot[p] = text;
    setFile(p, { text, mtime: 1 });
    shipped.add(p);
  }
  // Ask iOS not to clear the phone's library when storage runs low.
  await navigator.storage?.persist?.().catch(() => false);
  db = await openStore("ore-phone");
  const store = (mode: IDBTransactionMode) => db!.transaction("files", mode).objectStore("files");
  const get = (key: string) => stored(db!, key);
  const fresh = Object.fromEntries(Object.entries(snapshot).map(([p, t]) => [p, hash(t)]));
  if ((await get(SNAPSHOT)) !== id) {
    const before = ((await get(HASHES)) ?? null) as Record<string, string> | null;
    const keys = await new Promise<string[]>((done) => {
      const r = store("readonly").getAllKeys();
      r.onsuccess = () => done(r.result.map(String));
      r.onerror = () => done([]);
    });
    const macChanged = (p: string) => p.endsWith(FEED) || !before || before[p] !== fresh[p];
    await new Promise<void>((done) => {
      const s = store("readwrite");
      for (const p of keys) if (p !== SNAPSHOT && p !== HASHES && !OWN_LOG.test(p) && macChanged(p)) s.delete(p);
      s.put(id, SNAPSHOT);
      const r = s.put(fresh, HASHES);
      r.onsuccess = r.onerror = () => done();
    });
  }
  await new Promise<void>((done) => {
    const r = store("readonly").openCursor();
    r.onsuccess = () => {
      const c = r.result;
      if (!c) return done();
      const p = String(c.key);
      if (p === SNAPSHOT || p === HASHES) return c.continue();
      if (c.value === null) deleteFile(p);
      else {
        setFile(p, c.value as Entry);
        addDirs(p);
      }
      c.continue();
    };
    r.onerror = () => done();
  });
}

/** The phone's own append-only logs: only the phone writes them. */
const OWN_LOG = /\.iphone\.jsonl$/;
/** The IndexedDB key holding each snapshot file's hash, to tell which files the Mac changed between builds. */
const HASHES = "#snapshot-files";
/** FNV-1a: enough to tell whether a file changed between two snapshots. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36) + s.length.toString(36);
}

/** The IndexedDB key that holds which snapshot the phone's writes sit on. */
const SNAPSHOT = "#snapshot";

/** A binary file's entry. Its text is made only when read (a shared .txt or .csv is), never kept: decoded
 *  up front, an hour's audio was a second copy twice its size. */
const binary = (bytes: Uint8Array, mtime: number, unread?: true): Entry => ({
  mtime,
  bytes,
  ...(unread && { unread }),
  get text() {
    return new TextDecoder().decode(bytes);
  },
});
// The index uses mtime and size. A millisecond clock alone misses equal-length edits in one tick,
// including an atomic replacement or a delete and recreate. Keep local writes strictly ordered.
let writtenAt = 0;
const writeTime = (p: string) => (writtenAt = Math.max(Date.now(), writtenAt + 1, (files.get(p)?.mtime ?? 0) + 1));
/** `text` is the file's, or ignored when `bytes` are given. Explicit times (utimes) stay exact. */
function unavailable(p: string) {
  if (!disk) return;
  const path = rel(p);
  if (!failed.has(path) && (scratch(p) || !blockedPath(path))) return;
  const what = path === "reviews" || path.startsWith("reviews/") ? "Your review history" : "This file";
  return Object.assign(new Error(`${what} could not be read on this iPhone. Try again in a moment.`), { code: "EBUSY" });
}
function requireAvailable(p: string) {
  const error = unavailable(p);
  if (error) throw error;
}
function put(p: string, text: string, mtime = writeTime(p), bytes?: Uint8Array) {
  requireAvailable(p);
  const e: Entry = bytes ? binary(bytes, mtime) : { text, mtime };
  setFile(p, e);
  addDirs(p);
  if (scratch(p) && !p.endsWith(FEED)) return;
  if (bytes && disk) return p.startsWith(disk.prefix + "/") ? queue(p, { bytes }) : undefined;
  persist(p, e);
}
/** The lock and the search index are rebuilt each launch, never kept. */
const scratch = (p: string) => disk ? p.startsWith(disk.prefix + "/") && /^\.(ore|index)\//i.test(rel(p)) : /\/\.(ore|index)\//.test(p);
const FEED = "/.index/feeds.json";
function drop(p: string) {
  deleteFile(p);
  if (scratch(p) && !p.endsWith(FEED)) return;
  // A file from the snapshot gets a tombstone, so it stays deleted after a relaunch. One made on the
  // phone (every atomic write's temp file among them) is simply removed, or IndexedDB would keep a
  // dead key for each save.
  persist(p, shipped.has(p) ? "tombstone" : null);
}

// ---- on the phone: the selected folder (apps/phone/src-tauri/src/lib.rs).

type Invoke = <T>(cmd: string, args: Record<string, unknown> | Uint8Array, options?: { headers: Record<string, string> }) => Promise<T>;
type Stamped = [rel: string, mtime: number, stamp: string];
export type Scan = { files: Stamped[]; other?: string[]; blocked?: string[]; blockedDirs?: string[]; agentLink?: boolean };
export type FirstScan = Scan & { startedAt: number };
export type LibraryMode = { local: boolean; syncing: boolean; relative?: string | null };
let disk: { root: string; key: string; prefix: string; invoke: Invoke } & LibraryMode | null = null;
/** Longer than any one read or write of this phone's own folder takes, an hour's audio included. */
const ANSWER_S = 60;
/** Every ask to write has a higher number than the last, across a reload of the page too. The shell refuses one older
 *  than it has seen (lib.rs `in_turn`), so a write that arrives late never lands over a newer one. */
let turn = 0;
const nextTurn = () => (turn = Math.max(turn + 1, Date.now()));
/** The shell's folder commands, each given a time to answer. iOS can lose an answer while it suspends the app, and every
 *  save, command and sync after it waited on that one until Ore was closed. Asked once more, since a read or a whole-file
 *  write done twice changes nothing. A publish can't be repeated: `flush` looks whether it went through. */
const heard = (invoke: Invoke): Invoke => async <T>(cmd: string, args: Record<string, unknown> | Uint8Array, options?: { headers: Record<string, string> }) => {
  const ask = () => {
    const sent = args instanceof Uint8Array
      ? invoke<T>(cmd, args, { headers: { ...options?.headers, "x-turn": String(nextTurn()) } })
      : invoke<T>(cmd, cmd === "library_apply" || cmd === "library_publish" ? { ...args, turn: nextTurn() } : args, options);
    return answered(Promise.resolve(sent), ANSWER_S, "This iPhone didn’t answer. Ore tries again in a moment.");
  };
  return ask().catch((e) => {
    if (cmd === "library_publish" || !(e instanceof NoAnswer)) throw e;
    return ask();
  });
};
/** Folders whose publish was never answered: it may have gone through, so the next save looks before it tries again. */
const unanswered = new Set<string>();
/** Each file's native stamp as last read or written, to tell what the Mac changed since. */
const known = new Map<string, string>();
/** Files still awaiting a successful read, by stamp and number of null replies. A failed read may pass on the next
 *  scan (still being written), but one that never reads (not UTF-8) is asked again only once it changes or he taps Try again. */
const failed = new Map<string, { stamp: string; tries: number }>();
const TRIES = 3;
/** Writes and deletes (null) not sent yet, by library path. The last one for a path wins, so an atomic
 *  write's temp file never reaches the folder. A picture, audio or other binary goes as its raw bytes, one
 *  call each (lib.rs `library_write`): as base64 text an hour's audio cost several times its size. */
type Write = { text: string } | { bytes: Uint8Array };
type Op = Write | { publish: string; entries: [string, Write][] } | null;
let unsent = new Map<string, Op>();
/** Paths listed without a stamp or already sent since launch: a delete still goes to the folder
 *  even before the folder's stamp for it comes back (or a folder, which has no stamp). */
const sent = new Set<string>();
/** The flush that last sent each path: a failed batch keeps a path for the next try only while no newer
 *  flush has taken it, or a retry would put back an older write over a newer one that went through. */
const sentBy = new Map<string, number>();
let flushes = 0;
/** What a failed save left in `unsent`. A save already waiting behind it takes these first: a folder's delete tried
 *  again after a note was written into that folder would take the note with it. */
const retries = new Set<string>();
// The shell can lose an entire subtree, including names we have never seen on this launch.
// Keep the readable pages. Neither a missing entry nor a stale one can authorize a write.
let blocked: string[] = [];
let agentLink = false;
const blockedPath = (path: string) => blocked.some((p) => !p || path === p || path.startsWith(p + "/"));
let sending: Promise<void> = Promise.resolve();
// A later note must not create the source folder, or remove its inbox entry,
// if the shell fails to publish the whole folder first.
let publishing: Promise<boolean> | undefined;
// Includes a folder still queued for its first save or a retry.
const unpublished = new Set<string>();
/** Operations handed to the flush chain, including batches waiting behind the current native call. */
let inFlight = 0;
/** When the folder was last listed (mount, rescan, `fresh`). */
let scannedAt = 0;
/** For Settings: when the folder last took a write or a scan, and the last write it refused. */
let lastSync = 0;
let lastError: string | null = null;
export const syncState = () => ({ local: !!disk?.local, shared: !!disk && !disk.local, at: lastSync, scanned: scannedAt, unsent: unsent.size + inFlight, error: lastError });
/** Check the exact live mount for work in flight. Use its stable key for data saved across launches. */
export const syncFolder = () => disk?.root;
export const libraryKey = () => disk?.key;
export const localOnly = () => !!disk?.local && !disk.syncing;
let timer: ReturnType<typeof setTimeout> | undefined;

const rel = (p: string) => p.slice(disk!.prefix.length + 1);
function queue(p: string, op: Op) {
  // The newest write of a path goes to the end of the line. Left in an older write's place, a file put back after
  // its folder's delete was sent before that delete, and the folder lost it.
  unsent.delete(rel(p));
  retries.delete(rel(p));
  unsent.set(rel(p), op);
  writes++;
  timer ??= setTimeout(flush, 0);
}

const HEAVY = /\.(mp3|m4a|wav|aac|aiff|flac|mp4|mov|m4v)$/i;

/** Sends the writes made so far to the folder; resolves once they are on disk. */
export function flush(): Promise<void> {
  clearTimeout(timer);
  timer = undefined;
  if (publishing && unsent.size) return publishing.then((saved) => saved ? flush() : undefined);
  let ops = [...unsent].filter(([r, op]) => op !== null || known.has(r) || sent.has(r));
  unsent.clear();
  retries.clear();
  if (!ops.length || !disk) return sending;
  inFlight += ops.length;
  const n = ++flushes;
  for (const [r] of ops) sent.add(r), sentBy.set(r, n);
  const { root, invoke } = disk;
  const saving = sending.then(async () => {
    const owed = [...unsent].filter(([r]) => retries.has(r));
    for (const [r] of owed) unsent.delete(r), sentBy.set(r, n);
    retries.clear();
    inFlight += owed.length;
    ops = [...owed, ...ops];
    const published = new Set<string>();
    try {
      const stamps: Stamped[] = [];
      const enc = encodeURIComponent;
      // In the order they were made (a folder's delete before a file written into it), text and deletes in batches.
      let batch: [string, string | null, boolean][] = [];
      const send = async () => {
        if (batch.length) stamps.push(...(await invoke<Stamped[]>("library_apply", { root, ops: batch })));
        batch = [];
      };
      const writeBytes = async (r: string, bytes: Uint8Array) => {
        await send();
        stamps.push(await invoke<Stamped>("library_write", bytes, { headers: { "x-root": enc(root), "x-path": enc(r) } }));
      };
      const written: [string, Write][] = [];
      for (const [r, op] of ops) {
        if (op && "publish" in op) {
          for (const [suffix, entry] of op.entries) written.push([op.publish + suffix, entry]);
          await send();
          // Publishing moves the staged folder: gone from there and in its place, it went through. Still staged, it was
          // refused or never arrived, whatever else is at its place.
          const has = async (dir: string) => (await invoke<string | null>("library_bytes", { root, path: `${dir}/doc.md` })) !== null;
          const went = async () => {
            if (await has(r)) return false;
            if (await has(op.publish)) return true;
            throw new Error("This iPhone couldn’t check a shared source. Ore tries again in a moment.");
          };
          const again = unanswered.has(op.publish);
          if (!again) {
            // Stage even the binary writes on disk. Do not remove the inbox
            // original until the shell has published the complete folder.
            const start = stamps.length;
            for (const [suffix, entry] of op.entries) {
              if ("text" in entry) batch.push([r + suffix, entry.text, false]);
              else await writeBytes(r + suffix, entry.bytes);
            }
            await send();
            for (const stamp of stamps.slice(start)) stamp[0] = op.publish + stamp[0].slice(r.length);
          }
          if (!again || !(await went()))
            await invoke("library_publish", { root, stage: r, target: op.publish }).catch(async (e) => {
              if (!(e instanceof NoAnswer)) throw e;
              unanswered.add(op.publish);
              if (!(await went())) throw e;
            });
          unanswered.delete(op.publish);
          published.add(r);
          unpublished.delete(op.publish);
        } else {
          if (!op || "text" in op) batch.push([r, op?.text ?? null, false]);
          else await writeBytes(r, op.bytes);
          if (op) written.push([r, op]);
        }
      }
      await send();
      // Audio and video on disk leave memory: nothing reads them back here (they play from the folder), and an
      // hour's episode is 60 MB or more. Listed like any file the phone doesn't load.
      for (const [r, op] of written) {
        sent.add(r);
        const p = `${disk!.prefix}/${r}`;
        if (op && "bytes" in op && HEAVY.test(r) && files.get(p)?.bytes === op.bytes) setFile(p, { text: "", mtime: Date.now(), unread: true });
      }
      for (const [r, ms, stamp] of stamps) {
        if (listed(r)) known.set(r, stamp);
        const e = files.get(`${disk!.prefix}/${r}`);
        // A folder acknowledgment must not wind a newer local write's clock back.
        if (e) e.mtime = Math.max(e.mtime, ms);
      }
      [lastSync, lastError] = [Date.now(), null];
      for (const [r, op] of ops) if (op === null) for (const k of [...known.keys()]) if (k === r || k.startsWith(r + "/")) known.delete(k);
      return true;
    } catch (e) {
      // Retry in the original order, ahead of edits made during the save.
      // A newer write to the same path still wins, even if already sent.
      const retry = ops.filter(([r]) => !published.has(r) && !unsent.has(r) && sentBy.get(r) === n);
      unsent = new Map([...retry, ...unsent]);
      for (const [r] of retry) retries.add(r);
      lastError = String(e);
      dispatchEvent(new CustomEvent("ore:save-failed", { detail: String(e) }));
      return false;
    } finally {
      inFlight -= ops.length;
    }
  });
  if (ops.some(([, op]) => op && "publish" in op)) publishing = saving;
  sending = saving.then(() => { if (publishing === saving) publishing = undefined; });
  return sending;
}

/** How many writes and deletes the folder has been owed so far: a command takes it before it runs. */
let writes = 0;
export const wrote = () => writes;
/** Resolves once what was written since `mark` is in the folder (or its save has failed and said so, kept for the
 *  next try). A command answers after this, so a rating he saw taken is on the phone's disk: before, the answer came
 *  first and iOS ending the app in between lost it. Nothing written since: no wait, even behind another's save. */
export const landed = (mark: number): Promise<void> => (disk && writes !== mark ? flush() : Promise.resolve());

/** Never reload or send a deletion from a folder whose writes have not all landed. */
export async function saveToDisk() {
  await flush();
  if (syncState().unsent) throw new Error("Ore hasn’t saved every change yet. Keep it open and try again.");
}

// An iOS update moves the private container. Other mounts keep their own full paths.
export const folderKey = (root: string, { local, relative }: LibraryMode) => local && relative ? "app:" + relative : root;

type Mount = {
  scan: FirstScan;
  ready: Promise<number>;
  selected: Map<string, Promise<number>>;
  documents: Map<string, string>;
  preview?: Promise<void>;
};
let mounting: Promise<Mount | undefined> | undefined;
export const mountingDisk = () => !!mounting;

/** Load the files already on this phone. The next scan brings in late downloads. */
export async function mountDisk(prefix: string, root: string, invoke: Invoke, mode: LibraryMode = { local: false, syncing: false }, listing?: Promise<FirstScan>) {
  const { local, syncing } = mode;
  const key = folderKey(root, mode);
  const here = disk = { root, key, prefix, invoke: heard(invoke), local, syncing };
  // Restore downloaded posts alongside the scan. Only a Feed command needs to wait for this.
  // Each native folder has its own key. A missing device store is a cold cache.
  chain = openStore("ore-phone-feeds").then(async (store) => {
    if (disk !== here) return;
    db = store;
    const entry = await stored<Entry>(store, key);
    if (disk !== here) return;
    const p = prefix + FEED;
    if (typeof entry?.text === "string" && !files.has(p)) {
      setFile(p, entry);
      addDirs(p);
    }
  }).catch(() => {});
  // A long read or suspension can outlive the first listing. The first command
  // ages it from the scan request, even when React started after that request.
  const startedAt = Date.now();
  const opening = mounting = (async () => {
    const scan = listing ? await listing : { ...await here.invoke<Scan>("library_scan", { root }), startedAt };
    // Another launch attempt may already be using a newer listing.
    if (disk !== here) return;
    reconcileListing(scan);
    listOthers(scan.other);
    const documents = new Map<string, string>();
    return { scan, ready: readFiles(scan.files, undefined, documents), selected: new Map<string, Promise<number>>(), documents };
  })();
  try {
    const active = await opening;
    if (!active) return;
    await active.ready;
    if (opening !== mounting) return;
    scannedAt = active.scan.startedAt;
  } finally {
    if (mounting === opening) mounting = undefined;
  }
  lastSync = Date.now();
  // iOS may suspend the app soon after it leaves the screen: what it wrote goes now.
  addEventListener("visibilitychange", () => document.hidden && void flush());
}

/** Files the phone doesn't load (a source's audio or PDF) still show in the folder's listing, so the core
 *  finds them (`sourceFile`); the screens open them from disk (convertFileSrc). */
function listOthers(other: string[] = []) {
  // One the Mac deleted since leaves the listing too.
  const now = new Set(other.map((r) => `${disk!.prefix}/${r}`));
  let gone = false;
  for (const [p, e] of files) if (e.unread && !now.has(p) && !blockedPath(rel(p))) gone = deleteFile(p);
  if (gone) pruneDirs();
  for (const r of other) {
    sent.add(r);
    const p = `${disk!.prefix}/${r}`;
    if (files.has(p)) continue;
    setFile(p, { text: "", mtime: 0, unread: true });
    addDirs(p);
  }
}

/** Loads one listed file's bytes from the folder, so the core can read it: a file the share sheet saved to
 *  the inbox. False when it isn't there to load. */
export async function load(p: string): Promise<boolean> {
  const e = files.get(p);
  if (!e) return false;
  if (!e.unread || e.bytes) return true;
  if (!disk) return false;
  const bytes = await readBytes(disk, rel(p));
  if (!bytes) return false;
  setFile(p, binary(bytes, e.mtime, true));
  return true;
}

async function readBytes(here: NonNullable<typeof disk>, path: string) {
  const data = await here.invoke<string | null>("library_bytes", { root: here.root, path });
  return data == null ? null : Uint8Array.from(atob(data), c => c.charCodeAt(0));
}

// Keep the name in its directory. Otherwise a missing month looks like no reviews and a preview
// with a note looks empty. The sentinel is memory only and disappears on arrival or removal.
function listUnavailable(r: string) {
  const p = `${disk!.prefix}/${r}`;
  if (files.has(p)) return;
  setFile(p, { text: "", mtime: -1 });
  addDirs(p);
  known.set(r, "unavailable");
}

function setUnavailable({ blocked: missing = [], blockedDirs = [], agentLink: alias }: Scan) {
  // On first launch even a name we have never seen must be listed, so a reader
  // can't merge only the device logs that happened to arrive (F1721).
  blocked = missing;
  agentLink = alias === true;
  for (const r of blocked) {
    const p = `${disk!.prefix}/${r}`;
    if (!r || dirs.has(p)) continue;
    // A first scan may know only a folder's name. Keep a source discoverable
    // by id and let a list report a missing year alongside the readable ones.
    if (/^items\/\d{4}$/.test(r)) {
      mkdirSync(p);
      known.set(r, "unavailable");
    } else if (/^items\/\d{4}\/[^/]+$/.test(r) && (blockedDirs.includes(r) || (r.at(-27) === "-" && isUlid(r.slice(-26))))) {
      listUnavailable(r + "/doc.md");
    } else listUnavailable(r);
  }
}

/** A read-only request during launch can use a complete part of the first scan.
 *  The Reader needs every file of one article, the Feed every device's marks. */
export const openingSource = (id: string) => readOpening({ id });
export const openingFeed = () => readOpening("feeds");
export const openingSkills = () => readOpening("skills.yaml");

/** Compare the restored catalog with the same scan used for launch. Only documents that changed
 *  need text. An independent read must never make a partial article available to another command. */
export async function openingDocuments(stamps: ReadonlyMap<string, string | undefined>, changed: (path: string, text: string | null) => void) {
  const here = disk, opening = mounting, active = await opening;
  if (!here || !active || opening !== mounting) return false;
  const removed = new Set(stamps.keys());
  const pending: string[] = [];
  for (const [path, , stamp] of active.scan.files) {
    if (!/^items\/[^/.][^/]*\/[^/.][^/]*\/doc\.md$/.test(path)) continue;
    removed.delete(path);
    if (stamps.get(path) === stamp) continue;
    if (!failed.has(path)) changed(path, readFileSync(here.prefix + "/" + path, "utf8"));
    else pending.push(path);
  }
  // An offloaded file or a blocked folder keeps its last known URL.
  for (const path of removed) if (!blockedPath(path)) changed(path, null);
  if (!pending.length) return true;
  // A launch has one listing and one restored catalog. Opening Feed again
  // shares the work, including any still-stalled native requests.
  active.preview ??= checkDocuments(here, active, pending);
  await active.preview;
  if (opening !== mounting) return false;
  for (const path of pending) {
    const text = failed.has(path) ? active.documents.get(path) : readFileSync(here.prefix + "/" + path, "utf8");
    if (text !== undefined) changed(path, text);
  }
  return true;
}

async function checkDocuments(here: NonNullable<typeof disk>, active: Mount, pending: string[]) {
  // A document read for Feed never publishes a partial article into the shared file map.
  const budgetMs = 150, stepMs = 15;
  const end = Date.now() + budgetMs;
  let next = 0, done = false;
  const check = async (path: string) => {
    if (!failed.has(path) || active.documents.has(path)) return;
    try {
      const bytes = await readBytes(here, path);
      if (bytes && disk === here) active.documents.set(path, fatal.decode(bytes));
    } catch { /* Keep the last URL. The full read reports an unavailable source. */ }
  };
  // Two readers. If both stall, let each move on after 15 ms, at most ten
  // outstanding slow requests each within the 150 ms preview budget.
  const read = async () => {
    const late: Promise<void>[] = [];
    while (!done && here === disk && next < pending.length && Date.now() < end && late.length < budgetMs / stepMs) {
      const request = check(pending[next++]!);
      let slow: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([request, new Promise<void>(resolve => {
        slow = setTimeout(() => { late.push(request); resolve(); }, stepMs);
      })]);
      clearTimeout(slow);
    }
    await Promise.all(late);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const budget = new Promise<void>(resolve => { timer = setTimeout(resolve, budgetMs); });
    await Promise.race([active.ready, Promise.all([read(), read()]), budget]);
  } finally {
    done = true;
    clearTimeout(timer);
  }
}

async function readOpening(target: { id: string } | "feeds" | "skills.yaml") {
  const opening = mounting;
  if (!opening || (typeof target === "object" && !isUlid(target.id))) return false;
  const active = await opening;
  if (!active || opening !== mounting) return false;
  const { scan, ready, selected } = active;
  // The Reader and Feed only need skills.yaml to exist. Request its contents
  // independently when the learner opens the list of skills.
  if (blockedPath("skills.yaml") || !scan.files.some(([r]) => r === "skills.yaml")) return false;
  let dir: string;
  if (typeof target === "string") dir = target;
  else {
    // Never guess from a preview, a short id, a renamed folder or one of several copies.
    const docs = scan.files.filter(([r]) => r.endsWith(`-${target.id}/doc.md`) && /^items\/[^/]+\/[^/]+\/doc\.md$/.test(r));
    if (docs.length !== 1) return false;
    dir = parent(docs[0]![0]);
  }
  const needed = (r: string) => r === dir || r.startsWith(dir + "/") || (target === "feeds" && r === "feeds.yaml");
  if (blockedPath(dir) || blocked.some(needed)) return false;
  // A slow file may share the native read. Ask for just these files once
  // across concurrent opens. Either read can finish it first.
  const pending = scan.files.filter(([r]) => needed(r) && failed.has(r));
  if (pending.length) {
    let reading = selected.get(dir);
    if (!reading) {
      reading = readFiles(pending, opening).finally(() => selected.delete(dir));
      selected.set(dir, reading);
    }
    await Promise.race([ready, reading]);
  }
  if (opening !== mounting) return false;
  // A failed selected read needs an immediate, retryable error. Falling back
  // to the full launch here would hide Try again behind the slow file.
  for (const [r] of pending) requireAvailable(`${disk!.prefix}/${r}`);
  return true;
}

async function readFiles(list: Stamped[], opening?: typeof mounting, documents?: Map<string, string>): Promise<number> {
  const here = disk!;
  // A scan can say a download finished just before the whole library_read call is
  // interrupted. Keep both placeholders and old copies guarded until we have the
  // actual text. An interrupted request spends none of the per-file retry budget.
  for (const [r, , stamp] of list) {
    if (unsent.has(r)) continue;
    if (failed.get(r)?.stamp !== stamp) failed.set(r, { stamp, tries: 0 });
    listUnavailable(r);
  }
  const parts: Stamped[][] = [];
  for (let i = 0; i < list.length; i += 400) parts.push(list.slice(i, i + 400));
  // Asked for together: one after another, seven parts of a 950-source library held the launch about 260 ms.
  const got = await Promise.all(parts.map(async (files) => {
    const texts = await here.invoke<(string | null)[]>("library_read", { root: here.root, paths: files.map(([r]) => r) });
    // Feed can compare the URLs in a completed batch while the rest are still
    // coming in. Only the full read below publishes the files to other commands.
    if (documents) files.forEach(([path], i) => {
      const text = texts[i];
      if (text != null && path.endsWith("/doc.md")) documents.set(path, text);
    });
    return texts;
  }));
  if (disk !== here || (opening && opening !== mounting)) return 0;
  let landed = 0;
  parts.forEach((batch, n) => {
    const texts = got[n]!;
    batch.forEach(([r, mtime, stamp], j) => {
      // A successful read consumes this request. The later response must
      // never reapply older bytes, even after a local edit reached disk.
      const request = failed.get(r);
      if (unsent.has(r) || request?.stamp !== stamp) return;
      const text = texts[j];
      if (text == null) {
        request.tries++;
        return;
      }
      failed.delete(r);
      known.set(r, stamp);
      landed++;
      const p = `${disk!.prefix}/${r}`;
      setFile(p, { text, mtime: Math.max(mtime, (files.get(p)?.mtime ?? -1) + 1) });
      addDirs(p);
    });
  });
  return landed;
}

/** Reads in what changed in the folder since (what Ore Sync brought); true if anything did, here or
 *  in a `fresh` since the last rescan. A file this phone is still sending keeps the phone's version. */
export async function rescan({ retryFailed = false } = {}): Promise<boolean> {
  const came = await scan(retryFailed);
  const before = unseen;
  unseen = false;
  return came || before;
}

/** A change `fresh` read in that no rescan has reported yet: the screens redraw on the next one. */
let unseen = false;
/** Before each command (core.ts `run`): the folder's changes read in first, at most one scan in `within` ms. A
 *  file is written whole from memory, so a command run on a copy older than the folder's saved it over the Mac's
 *  edit: a rename, an archive, a new skill or a note line the phone, on screen, hadn't scanned for yet (up to 30 s,
 *  F765). */
export { FRESH_MS };
/** True when it read something in. It waits for no write: while this phone's own are still going out (an hour's
 *  audio can take a while) it leaves the folder for the next scan, so a command never waits on an upload. */
export async function fresh(within = FRESH_MS): Promise<boolean> {
  if (!disk || recentScan(scannedAt, within) || inFlight || unsent.size) return false;
  const came = await scan();
  if (came) unseen = true;
  return came;
}

async function scan(retryFailed = false): Promise<boolean> {
  if (!disk) return false;
  scannedAt = Date.now();
  await flush();
  let scan: Scan;
  try {
    scan = await disk.invoke<Scan>("library_scan", { root: disk.root });
  } catch (e) {
    // No reply is the same as an unreadable root. Keep the open document and
    // guard edits and sync until the next command has checked the folder.
    blocked = [""];
    scannedAt = 0;
    throw e;
  }
  const removed = reconcileListing(scan);
  const given = (r: string, stamp: string) => !retryFailed && failed.get(r)?.stamp === stamp && failed.get(r)!.tries >= TRIES;
  const changed = scan.files.filter(([r, , stamp]) => (known.get(r) !== stamp || failed.has(r)) && !unsent.has(r) && !given(r, stamp));
  const landed = await readFiles(changed);
  listOthers(scan.other);
  lastSync = Date.now();
  // Only what came in counts: a file that still can't be read is asked again, but changes nothing.
  return landed + removed > 0;
}

/** A retry can follow a partial first mount. Retire its files and failures by
 *  the same rules as any refresh, preserving blocked files and pending edits. */
function reconcileListing(scan: Scan) {
  setUnavailable(scan);
  if (!known.size && !failed.size) return 0;
  const seen = new Set(scan.files.map(([rel]) => rel));
  const gone = [...known.keys()].filter((r) => !seen.has(r) && !unsent.has(r) && !blockedPath(r));
  for (const r of gone) {
    known.delete(r);
    deleteFile(`${disk!.prefix}/${r}`);
  }
  if (gone.length) pruneDirs();
  for (const r of failed.keys()) if (!seen.has(r) && !blockedPath(r)) failed.delete(r);
  return gone.length;
}

/** Folders left with nothing in them (a source the Mac deleted) go, as they do on disk. */
function pruneDirs() {
  const full = new Set<string>(["/"]);
  for (const f of files.keys()) for (let d = parent(f); !full.has(d); d = parent(d)) full.add(d);
  for (const r of blocked) for (let d = `${disk!.prefix}/${r}`; !full.has(d); d = parent(d)) full.add(d);
  for (const d of [...dirs]) if (d.startsWith(disk!.prefix + "/") && !full.has(d)) deleteDir(d);
}

// ---- Ore Sync (docs/design/ore-sync.md): the library as sync sees it, by path from its root. A write lands in memory
// at once and goes to the folder as any write does; one the phone made meanwhile wins, for the next sync to merge.

const same = (a: Uint8Array | null, b: Uint8Array | null) => (a === null || b === null ? a === b : a.byteLength === b.byteLength && a.every((x, i) => x === b[i]));
const fatal = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export function syncFiles(prefix: string, turn: <T>(f: () => Promise<T>) => Promise<T>, history?: State): Files {
  const full = (r: string) => `${prefix}/${r}`;
  const read = async (r: string, writing = false): Promise<Uint8Array | null> => {
    // A pull can reach a share before the next listing. Defer even a new
    // path below it, whether the share arrived before or after the read.
    for (const dir of unpublished) if (r === dir || r.startsWith(dir + "/")) throw writing ? changed() : new Away(r);
    if (failed.has(r) || blockedPath(r)) throw new Away(r);
    const p = full(r);
    if (!files.has(p) || dirs.has(p)) return null;
    // Listed but not loaded: it is here, so never a delete; it waits for a sync that can read it.
    if (!(await load(p))) throw new Away(r);
    const e = files.get(p)!;
    if (e.bytes) return e.bytes;
    // The folder reads a thumbnail as a data URL of its bytes (lib.rs `library_read`): sent as that text, every sync
    // wrapped it once more (F1259).
    const url = PICTURE.test(p) ? /^data:image\/[\w.+-]+;base64,/.exec(e.text) : null;
    return url ? Uint8Array.from(atob(e.text.slice(url[0].length)), (c) => c.charCodeAt(0)) : new TextEncoder().encode(e.text);
  };
  const changed = () => new Changed("changed here meanwhile");
  const aside = `${prefix}/.ore/conflicts/${new Date().toISOString().replace(/[:.]/g, "-")}`;
  return {
    // Straight to the folder: what is under .ore is otherwise kept in memory only, and this copy must outlast the app.
    keep: (r, bytes) => turn(async () => {
      const p = `${aside}/${r}`;
      if (!disk || !p.startsWith(disk.prefix + "/")) return put(p, "", undefined, bytes);
      queue(p, { bytes });
      await saveToDisk();
    }),
    list: () => turn(async () => {
      // Anything missing from this list that was synced before would be sent as a deletion.
      await saveToDisk();
      const paths = new Set(failed.keys());
      for (const p of files.keys()) if (p.startsWith(prefix + "/") && !scratch(p) && !dirs.has(p)) paths.add(p.slice(prefix.length + 1));
      if (blocked.length) {
        if (!agentLink || !history || blocked.some((p) => p !== "CLAUDE.md"))
          throw new Error("Ore couldn’t check every file on this iPhone. Check the library folder and try again.");
        // As on Mac, the generated link is not a file to upload. A file or
        // subtree it displaced must still return Away, never a deletion.
        for (const p of paths) if (blockedPath(p)) paths.delete(p);
        for (const f of Object.values(history.files)) if (f.hash !== null && blockedPath(f.path)) paths.add(f.path);
      }
      return [...paths];
    }),
    read: (r) => turn(() => read(r)),
    write: (r, bytes, before) => turn(async () => {
      if (!same(await read(r, true), before)) throw changed();
      const p = full(r);
      addDirs(p);
      let text: string | null = null;
      try {
        text = fatal.decode(bytes);
      } catch {}
      if (text !== null && !text.includes("\0") && !PICTURE.test(p)) put(p, text);
      else put(p, "", undefined, bytes);
    }),
    remove: (r, before) => turn(async () => {
      if (!same(await read(r, true), before)) throw changed();
      if (files.has(full(r))) drop(full(r));
      pruneDirs();
    }),
  };
}

// ---- the node:fs functions the core uses.

export const existsSync = (p: string) => files.has(p) || dirs.has(p);
/** A binary file read with no encoding, as Node's Buffer is: its bytes, and its text if printed. */
class Bytes extends Uint8Array {
  toString() {
    return new TextDecoder().decode(this);
  }
}
/** With an encoding, the text. With none, its bytes, as Node gives a Buffer: core reads a picked file that way
 *  whatever it holds, and a shared .md read back as a string came in empty (PHONE-04). */
export function readFileSync(p: string, enc?: unknown): string {
  const e = files.get(p);
  // A previously readable article may stay open. Never substitute old or empty edits or ratings.
  if (!e || e.mtime === -1 || !p.endsWith("/doc.md")) requireAvailable(p);
  if (!e) throw err("ENOENT", p);
  if (e.unread && !e.bytes) throw Object.assign(new Error(`not loaded on iPhone: ${p}`), { code: "EISDIR" });
  // One block copy: Bytes.from walked an hour's audio byte by byte and held over a gigabyte while it did.
  if (enc === undefined) return (e.bytes ? new Bytes(e.bytes) : new Bytes(new TextEncoder().encode(e.text))) as unknown as string;
  return e.text;
}
export const writeFileSync = (p: string, s: string | Uint8Array) => (typeof s === "string" ? put(p, s) : put(p, "", undefined, s));
export const appendFileSync = (p: string, s: string) => put(p, (files.get(p)?.text ?? "") + s);
export function mkdirSync(p: string, _o?: unknown) {
  // The folder and every parent not made yet: adding p first stopped addDirs at once (it stops at a known
  // folder), so a first source in an empty library left items/ unlisted and the source nowhere.
  addDirs(p + "/x");
}
export const unlinkSync = (p: string) => {
  requireAvailable(p);
  if (!files.has(p)) throw err("ENOENT", p);
  drop(p);
};
// Empty folders exist only in the phone's directory index. Never queue a
// recursive disk deletion for a directory whose contents may not be loaded.
export function rmdirSync(p: string) {
  if (!dirs.has(p)) throw err(files.has(p) ? "ENOTDIR" : "ENOENT", p);
  if (children.get(p)?.size) throw err("ENOTEMPTY", p);
  deleteDir(p);
}
export function rmSync(p: string, _o?: unknown) {
  if (disk && p.startsWith(disk.prefix + "/")) requireAvailable(p);
  if (disk) for (const r of [...failed.keys(), ...blocked]) {
    const file = `${disk.prefix}/${r}`;
    if (file === p || file.startsWith(p + "/")) requireAvailable(file);
  }
  // A folder goes whole on disk, with what the phone never loaded (a source's original PDF).
  if (disk && dirs.has(p) && p.startsWith(disk.prefix + "/") && !scratch(p)) {
    sent.add(rel(p));
    queue(p, null);
  }
  for (const f of [...files.keys()]) if (f === p || f.startsWith(p + "/")) drop(f);
  for (const d of [...dirs]) if (d === p || d.startsWith(p + "/")) deleteDir(d);
}
export function renameSync(a: string, b: string) {
  requireAvailable(a);
  if (dirs.has(a) && /\/\.ore\/share-[a-z0-9]+$/i.test(a)) {
    requireAvailable(b);
    if (existsSync(b)) throw err("EEXIST", b);
    const staged = [...files].filter(([p]) => p.startsWith(a + "/"));
    if (!files.has(a + "/doc.md")) throw err("ENOENT", a);
    const entries: [string, Write][] = [];
    for (const [p, e] of staged) {
      const suffix = p.slice(a.length), to = b + suffix;
      setFile(to, e);
      addDirs(to);
      if (disk) entries.push([suffix, e.bytes ? { bytes: e.bytes } : { text: e.text }]);
      else persist(to, e);
    }
    if (disk) {
      unpublished.add(rel(b));
      queue(a, { publish: rel(b), entries });
    }
    rmSync(a);
    return;
  }
  copyFileSync(a, b);
  drop(a);
}
export const copyFileSync = (a: string, b: string) => {
  readFileSync(a); // throws for a missing file, and for one the phone lists but hasn't loaded
  const e = files.get(a)!;
  put(b, e.bytes ? "" : e.text, undefined, e.bytes);
};
// copyFileSync's flags (core asks for a clone, COPYFILE_FICLONE): the phone's copy is in memory either way.
export const constants = { COPYFILE_FICLONE: 2 };
export const mkdtempSync = (prefix: string) => {
  const d = `${prefix}${Math.random().toString(36).slice(2, 8)}`;
  mkdirSync(d);
  return d;
};

type Dirent = { name: string; isDirectory: () => boolean; isFile: () => boolean };
export function readdirSync(p: string, o?: { withFileTypes?: boolean }): any {
  if (disk && p.startsWith(disk.prefix + "/")) requireAvailable(p);
  if (!dirs.has(p)) throw err("ENOENT", p);
  const list = [...(children.get(p) ?? [])].sort(([a], [b]) => (a < b ? -1 : 1));
  return o?.withFileTypes ? list.map(([name, dir]): Dirent => ({ name, isDirectory: () => dir, isFile: () => !dir })) : list.map(([n]) => n);
}
export function statSync(p: string): ReturnType<typeof info>;
export function statSync(p: string, options: { throwIfNoEntry: false }): ReturnType<typeof info> | undefined;
export function statSync(p: string, options?: { throwIfNoEntry?: boolean }) {
  if (existsSync(p)) return info(p);
  if (options?.throwIfNoEntry !== false) throw err("ENOENT", p);
}
function info(p: string) {
  const e = files.get(p);
  // Invalidate any cached log or annotation read when the new version could not be loaded.
  const name = disk && rel(p);
  const away = name && (failed.has(name) || blockedPath(name));
  const m = away ? -1 : e?.mtime ?? 1;
  const diskStamp = name && !away ? known.get(name) : undefined;
  // The Reader may still show a previously loaded article. A scan must know
  // those bytes are only a fallback, not the current version on disk.
  return { mtimeMs: m, mtime: new Date(m), size: e?.bytes?.length ?? e?.text.length ?? 0, diskStamp,
    unavailable: away ? unavailable(p) : undefined, isDirectory: () => !e, isFile: () => !!e };
}
export const lstatSync = statSync;
export const realpathSync = (p: string) => p;
// The phone has no symbolic links. The Mac's move command is in the shared table.
export function readlinkSync(p: string): never {
  throw err(existsSync(p) ? "EINVAL" : "ENOENT", p);
}

// The library lock (lock.ts) is a file opened exclusively; the phone runs one command at a time.
// appendJsonl reads a log's last byte ("r") to see whether it ends in a newline.
const open = new Map<number, string>();
export function openSync(p: string, flags?: string) {
  if (flags === "r") {
    requireAvailable(p);
    if (!files.has(p)) throw err("ENOENT", p);
  } else {
    if (flags === "wx" && files.has(p)) throw err("EEXIST", p);
    put(p, files.get(p)?.text ?? "");
  }
  const fd = 3 + open.size;
  open.set(fd, p);
  return fd;
}
export function readSync(fd: number, buf: Uint8Array, offset: number, length: number, position: number) {
  // Positions count characters, as statSync's size does here.
  const bytes = new TextEncoder().encode((files.get(open.get(fd) ?? "")?.text ?? "").slice(position, position + length)).subarray(0, length);
  buf.set(bytes, offset);
  return bytes.length;
}
export const writeSync = (_fd: number, s: string) => s.length;
export const closeSync = (fd: number) => void open.delete(fd);
export const symlinkSync = () => {};
export const cpSync = () => {};
/** The Mac's folder watch for Ore Sync (core sync/watch.ts) has no place here: the phone's own writes go through this layer. */
export const watch = () => ({ close() {} });
export function utimesSync(p: string, _atime: Date | number, mtime: Date | number) {
  const e = files.get(p);
  if (!e) throw err("ENOENT", p);
  put(p, e.text, +mtime);
}

export default {
  existsSync, readFileSync, writeFileSync, appendFileSync, mkdirSync, unlinkSync, rmdirSync, rmSync, renameSync, copyFileSync, constants, mkdtempSync,
  readdirSync, statSync, lstatSync, readlinkSync, realpathSync, openSync, readSync, writeSync, closeSync, symlinkSync, cpSync, utimesSync,
};
