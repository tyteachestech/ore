import { fileId, hashOf, open, seal, type Keys } from "./crypto.ts";
import { appendOnly, merge } from "./merge.ts";

// One device's side of Ore Sync (docs/design/ore-sync.md): pull what the other devices synced, merge it with what
// changed here, then send what changed here. Plain TypeScript over three seams (the server, the device's files and
// the state it keeps between runs), so the Mac, the iPhone and the tests run the same code.

/** One file's newest version on the server. `blob` names its sealed bytes; null is a delete. */
export interface Entry {
  seq: number;
  id: string;
  version: number;
  blob: string | null;
  size: number;
}

/** A version the server still keeps after it was replaced or deleted (30 days). `replaced`: when, in seconds. */
export interface Old {
  id: string;
  version: number;
  blob: string;
  size: number;
  replaced: number;
}

export type Put =
  | { ok: true; entry: Entry }
  /** Another device wrote first: `current` is the server's newest version, to merge with. */
  | { ok: false; current: Entry }
  /** The server won't keep it (the library is over its room): said in words to show. */
  | { ok: false; refused: string };

export class SyncError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** The library's log on Ore Sync, as a device sees it. */
export interface Remote {
  /** The newest entry of each file changed after `since`, oldest first, the log's head, and the log's own id, which
   *  changes when the server's log starts again (emptied). */
  changes(since: number): Promise<{ entries: Entry[]; seq: number; log?: string }>;
  /** A missing version rejects with SyncError status 404. Other failures are retried. */
  blob(name: string): Promise<Uint8Array>;
  /** A new version of a file made from version `base` (0 for a file the device never saw), or its delete. */
  put(id: string, base: number, sealed: Uint8Array | null, size: number): Promise<Put>;
  /** The replaced and deleted versions the server still keeps, newest replaced first: what a restore can bring
   *  back (restore.ts). Absent on a server from before it listed them. */
  versions?(): Promise<Old[]>;
}

/** The library's files on this device, by path from the library's root. A write or remove passes the file as sync
 *  last read it (`before`, null when it wasn't there): a device whose own writes can land meanwhile (the Mac's app,
 *  an agent) refuses with `Changed` when the file no longer is that, and the next sync merges the newer edit. */
export interface Files {
  list(): Promise<string[]>;
  read(path: string): Promise<Uint8Array | null>;
  write(path: string, bytes: Uint8Array, before: Uint8Array | null): Promise<void>;
  remove(path: string, before: Uint8Array | null): Promise<void>;
  /** Sets aside this device's copy of a file the server's copy is about to replace, where nothing syncs (`.ore/`),
   *  so it can be brought back by hand. Must land before it resolves. */
  keep(path: string, bytes: Uint8Array): Promise<void>;
}

/** A file changed on this device while sync was writing it: left as it is, for the next sync. */
export class Changed extends Error {}

/** A file that is here but can't be read now (iCloud took it off the disk to save room, the iPhone couldn't load
 *  it): listed, so it is never sent as a delete, and left as it is until it can be read. */
export class Away extends Error {}

/** A file this disk cannot store until a name on one device changes (F1387). */
export class BlockedPath extends Error {}

/** Said when the library's own settings file, which every library has and sync has seen here, is gone from the folder. */
export const LIBRARY_GONE = "This library’s folder is missing its files. Ore Sync is paused so nothing is deleted on your other devices. Put the folder back, then sync again.";

const SETTINGS = "skills.yaml";
/** Files in folders that, all gone at once, mean the folder was lost and not that he deleted them. */
export const MANY = 10;

export const WRONG_KEY = "This device's recovery code doesn't open your synced library. Turn Ore Sync off here, then join with the code from your other device.";

/** What a device keeps between runs, per device (in `.ore/`, which never syncs): the last log entry it took, and
 *  each file as it last synced. `hash` null is a file that isn't there. */
export interface State {
  /** The server log this state is of (`changes`' `log`). */
  log?: string;
  seq: number;
  /** Previous synced notes seen here. Only references, never a second copy of the text. */
  notes?: NoteVersion[];
  lastComplete?: number;
  /** Paths sync created here (no file there before) since it last saw the folder whole: none is a sign the folder
   *  is there, since a pull into a lost folder makes it again. Kept with the state, for the next sync. */
  unsure?: string[];
  files: Record<string, SyncedFile & {
    /** Before replacing a file, record which version the merged bytes will include. */
    replacing?: { next: SyncedFile; size: number; hash: string; conflict: boolean };
  }>;
}

interface SyncedFile {
  path: string;
  version: number;
  blob: string | null;
  hash: string | null;
}

export interface NoteVersion {
  id: string;
  path: string;
  blob: string;
  at: number;
  conflict: boolean;
}

/** Versions one note keeps in Note history beside its conflicts: its newest. */
const NOTE_OWN = 10;
const CONFLICT_LIMIT = 20;
const notePath = (path: string) => /^(?:items|skills)\/.+\/notes\.md$/.test(path);
function remember(state: State, id: string, prior: State["files"][string] | undefined, conflict = false) {
  if (!prior?.blob || !notePath(prior.path)) return;
  const v = { id, path: prior.path, blob: prior.blob, at: Date.now(), conflict };
  const notes = state.notes ?? [];
  if (notes.some((n) => n.blob === v.blob)) return;
  // Bound the device index without letting frequent ordinary edits bury a conflict, or one note typed in all day
  // (each sync of it is a version) crowd out every other note's: a note keeps its newest few.
  const all = [v, ...notes];
  const of = new Map<string, number>();
  const few = all.filter((n) => !n.conflict).filter((n) => of.set(n.id, (of.get(n.id) ?? 0) + 1).get(n.id)! <= NOTE_OWN);
  // Reserve a place for the newest conflict of each note, then fill spare places with
  // older conflicts in the same order. A single note can still use all 20 places.
  const conflicts = all.filter((n) => n.conflict);
  const newest = new Map<string, NoteVersion>();
  for (const version of conflicts) {
    if (!newest.has(version.id)) newest.set(version.id, version);
    if (newest.size === CONFLICT_LIMIT) break;
  }
  const kept = new Set(newest.values());
  for (const version of conflicts) {
    if (kept.size === CONFLICT_LIMIT) break;
    kept.add(version);
  }
  state.notes = [...conflicts.filter((n) => kept.has(n)), ...few.slice(0, 60)];
}

/** Read only: preview or copy, never replace an open editor's newer work. */
export async function recoverNote(d: Pick<Device, "state" | "keys" | "remote">, blob: string): Promise<string> {
  const v = d.state.notes?.find((n) => n.blob === blob);
  if (!v || !notePath(v.path)) throw new Error("This note version is no longer available.");
  const file = await open(d.keys, v.id, await d.remote.blob(v.blob));
  if (file.path !== v.path) throw new Error("This version belongs to a different note.");
  return new TextDecoder().decode(file.bytes);
}

/** The biggest sealed file Ore Sync takes: Cloudflare refuses a request body over 100 MB before Ore sees it. */
export const MAX_FILE = 100 * 1024 * 1024;
export const TOO_BIG = "A file over 100 MB is too big for Ore Sync, so it stays on this device.";

/** A picture's own bytes, unwrapped from the data URL (as many times over as it was) that an iPhone once synced in
 *  their place: its folder reads a picture as one (F1259). Any other file is left as it is. */
export function pictureBytes(path: string, bytes: Uint8Array): Uint8Array {
  let b = bytes;
  while (PICTURE.test(path)) {
    const head = /^data:image\/[\w.+-]+;base64,/.exec(new TextDecoder().decode(b.subarray(0, 64)));
    if (!head) break;
    try {
      b = Uint8Array.from(atob(new TextDecoder().decode(b.subarray(head[0].length))), (c) => c.charCodeAt(0));
    } catch {
      break;
    }
  }
  return b;
}
const PICTURE = /\.(jpe?g|png|gif|webp|avif)$/i;

export const UNREADABLE_HISTORY = "Couldn’t read sync history on this device. Sync is paused. Keep your local files and report this problem.";

/** A present but damaged history must never start a new library on either device. */
export function checkedState(state: State): State {
  if (!state?.files || typeof state.files !== "object" || Array.isArray(state.files) || !Number.isSafeInteger(state.seq) || state.seq < 0
    || Object.values(state.files).some((f) => !f || typeof f.path !== "string" || !Number.isSafeInteger(f.version)
      || (f.hash !== null && typeof f.hash !== "string") || (f.blob !== null && typeof f.blob !== "string"))
    || (state.unsure !== undefined && !Array.isArray(state.unsure))) throw new Error(UNREADABLE_HISTORY);
  return state;
}

export const emptyState = (): State => ({ seq: 0, files: {} });

/** What stays on each device and never syncs (D78.6): the index, the device's own settings and logs, git. */
/** Whatever its letters' case: on a Mac's disk `.GIT` is `.git`. */
export const synced = (path: string) => !/^(\.index|\.ore|\.git)(\/|$)/i.test(path) && !/(^|\/)\.DS_Store$/i.test(path);

/** A path a sealed file may be written to: a plain one inside the library, among what syncs. The path is inside the
 *  seal, so only a holder of the library key can name one; a key that got out must still not reach `.git/hooks`, or
 *  past the library, through `..` (F1384). */
export const plain = (path: string) => !path.includes("\0") && path.split("/").every((part) => part && part !== "." && part !== "..") && synced(path);

export interface Result {
  /** Files both devices changed in the same place: this device's edit is in the file, the other is a version. */
  conflicts: string[];
  /** Files this device held with no version in common with the server's: the server's copy is in the file, this
   *  device's was set aside (`Files.keep`). */
  replaced?: string[];
  /** Why some changes could not be sent or received. */
  refused?: string;
  /** Other devices kept writing first, round after round: some changes here wait for the next sync. */
  pending?: boolean;
  /** Files written or removed here: what the app shows must be read again. */
  changed: number;
}

export interface Device {
  keys: Keys;
  remote: Remote;
  files: Files;
  state: State;
  /** Save a merge fingerprint before a replacement lands, or its conflicting version before uploading. */
  checkpoint?: () => Promise<void> | void;
  /** After each file a pull took: how many of how many. The state then already holds it (save it there, and a sync
   *  cut off after resumes from that file on). */
  progress?: (done: number, of: number) => Promise<void> | void;
}

/** Files held back in this pull must not be sent back as edits or deletes. */
const held = new WeakMap<Result, { ids: Set<string>; problem?: string }>();
const heldBack = (result: Result) => held.get(result) ?? held.set(result, { ids: new Set() }).get(result)!;

/** Rounds of pull then push before giving up for now; each lost race means another device wrote in between. */
const ROUNDS = 5;

/** Brings this device and the server into step. `state` is changed in place: save it after, even on a throw. */
export async function sync(device: Device): Promise<Result> {
  const result: Result = { conflicts: [], changed: 0 };
  // Checked before the pull, so a pull never writes into a lost folder and makes it look alive, and again on the
  // listing push sends deletes from (F-new-sync-folder-rescan), against only files sync didn't write (F-new-sync-arrival-masks-loss).
  folderLost(device.state, await device.files.list());
  const { log, seq, files } = device.state;
  const before = { log, seq, files: { ...files } };
  try {
    for (let round = 0; round < ROUNDS; round++) {
      await pull(device, result);
      // The next upload can replace the server's only current pointer to the other note. Keep it locally
      // before that PUT: after a lost reply, a fresh pull would see only our own edit (F1640).
      if (result.conflicts.some(notePath)) await device.checkpoint?.();
      const again = await push(device, result);
      if (!again) break;
      if (round === ROUNDS - 1) result.pending = true;
    }
  } catch (e) {
    // What this pull took went into the lost folder, not the one he will put back: taken again next time, or that
    // folder's older copies would be sent over it (F-new-sync-restored-folder).
    if (e instanceof Error && e.message === LIBRARY_GONE) Object.assign(device.state, before);
    throw e;
  }
  // Show one actionable path at a time, alongside any server refusal.
  const problem = held.get(result)?.problem;
  if (problem) result.refused = result.refused ? `${problem} ${result.refused}` : problem;
  if (!result.pending) delete result.pending;
  if (!result.pending && !result.refused) device.state.lastComplete = Date.now();
  return result;
}

/** A file that synced and is no longer listed is sent as a delete. A folder that lost everything (a volume not
 *  mounted, a restore cut off, a folder made again by `ore init`) would delete the library on every device, so sync
 *  stops instead. Every library has skills.yaml and nothing in Ore removes it; `ore init` writes only top-level files,
 *  so a fresh folder holds none of the rest. A file sync created here (`unsure`) is no sign the folder is there; one
 *  the other device deleted is no longer expected. */
function folderLost(state: State, list: string[]) {
  const listed = new Set(list);
  const unsure = new Set(state.unsure);
  const kept = Object.values(state.files).filter((f) => f.hash !== null && !unsure.has(f.path)).map((f) => f.path);
  const inFolders = kept.filter((p) => p.includes("/"));
  const settings = Object.values(state.files).some((f) => f.hash !== null && f.path === SETTINGS);
  if ((settings && !listed.has(SETTINGS)) || (inFolders.length >= MANY && !inFolders.some((p) => listed.has(p)))) throw new Error(LIBRARY_GONE);
  delete state.unsure;
}

async function pull(d: Device, result: Result) {
  const { entries, seq, log } = await d.remote.changes(d.state.seq);
  // The server's log started again (it was emptied): take its whole log with no versions in common. A file another
  // device already sent again stands, this device's copy of it is set aside if it differs, and the rest is sent.
  // A state from before logs had ids, or a log behind this device's, counts as one that started again too.
  if ((log && log !== d.state.log && (d.state.log || d.state.seq > 0)) || seq < d.state.seq) {
    d.state.seq = 0;
    d.state.files = {};
    delete d.state.notes;
    delete d.state.lastComplete;
    d.state.log = log;
    return pull(d, result);
  }
  d.state.log = log;
  // An entry not taken (its file changed here meanwhile, or is away) comes again next sync: the log is read again
  // from just before it, and what was taken after it is skipped then by its version.
  let upTo = seq;
  for (const [i, entry] of entries.entries()) {
    if (!(await take(d, entry, result))) upTo = Math.min(upTo, entry.seq - 1);
    else if (upTo === seq) d.state.seq = Math.max(d.state.seq, entry.seq);
    await d.progress?.(i + 1, entries.length);
  }
  d.state.seq = Math.max(d.state.seq, upTo);
}

/** One version another device synced, written here, merged with any change made here since. False when it wasn't
 *  taken, to try again next sync. */
async function take(d: Device, entry: Entry, result: Result): Promise<boolean> {
  try {
    return await takeFile(d, entry, result);
  } catch (e) {
    if (!(e instanceof BlockedPath)) throw e;
    heldBack(result).ids.add(entry.id);
    heldBack(result).problem ??= e.message;
    result.pending = true;
    return false;
  }
}

async function takeFile(d: Device, entry: Entry, result: Result): Promise<boolean> {
  let was = d.state.files[entry.id];
  if (was && was.version >= entry.version) return true;
  const sealed = entry.blob ? await d.remote.blob(entry.blob) : null;
  const theirs = sealed
    ? await open(d.keys, entry.id, sealed).catch(() => {
        throw new Error(WRONG_KEY);
      })
    : null;
  // A file no device of Ore's would have sent: neither written, asked for again, nor sent back as a delete. A file
  // this device has under that id stays as it last synced, its next edit made from this version; else it is known
  // as not here.
  if (theirs && !plain(theirs.path)) {
    d.state.files[entry.id] = was ? { path: was.path, version: entry.version, blob: was.blob, hash: was.hash } : { path: "", version: entry.version, blob: entry.blob, hash: null };
    return true;
  }
  const path = theirs?.path ?? was?.path;
  // A picture that came as text is written as its bytes; kept as the server's, so the push after sends it healed.
  const bytes = theirs && path ? pictureBytes(path, theirs.bytes) : null;
  const theirHash = bytes ? await hashOf(bytes) : null;
  const sent = theirs && bytes !== theirs.bytes ? await hashOf(theirs.bytes) : theirHash;
  const next = { path: path ?? "", version: entry.version, blob: entry.blob, hash: sent };
  const accept = (file: SyncedFile, conflict = false) => {
    if (conflict) {
      result.conflicts.push(file.path);
      remember(d.state, entry.id, file, true);
    }
    remember(d.state, entry.id, was);
    was = d.state.files[entry.id] = file;
  };
  // A delete of a file this device never had: kept, so its next version here is made from this one.
  if (!path) return (accept(next), true);
  const local = await d.files.read(path).catch((e) => {
    // The sender renamed or removed the old file. A directory here already means
    // that file is absent. Keep the directory and accept the deletion.
    if (!theirs && e instanceof BlockedPath) return null;
    if (e instanceof Away) return undefined;
    throw e;
  });
  if (local === undefined) {
    result.pending = true;
    return false;
  }
  // Nothing in Ore removes skills.yaml, and it was there as this sync began: gone now, the folder went with it.
  if (path === SETTINGS && local === null && was?.hash) throw new Error(LIBRARY_GONE);
  // A crash can leave the merged file on disk with the old cursor. Verify the whole
  // replacement, allowing later appends here. If the server also moved on, merge
  // from the version already incorporated, not from the older common ancestor.
  const pending = was?.replacing;
  if (pending && local && local.length >= pending.size && (await hashOf(local.subarray(0, pending.size))) === pending.hash) {
    accept(pending.next, pending.conflict);
    if (pending.next.version === entry.version) return true;
  }
  const localHash = local ? await hashOf(local) : null;
  if (localHash !== theirHash && localHash !== (was?.hash ?? null)) {
    // Changed here too: merge from the version both started from, which the server still keeps.
    // One the server no longer keeps (a device offline past its 30 days) merges as having none.
    // A lost connection says nothing about expiry. Leave both edits and the cursor untouched for retry.
    // A server that answers but can't give this one version holds back this file alone: the rest still syncs.
    const prior = was?.blob ? await d.remote.blob(was.blob).catch((e) => {
      if (e instanceof SyncError && e.status === 404) return null;
      if (e instanceof SyncError && e.status >= 500) return undefined;
      throw e;
    }) : null;
    if (prior === undefined) {
      result.pending = true;
      heldBack(result).ids.add(entry.id);
      return false;
    }
    const base = prior ? (await open(d.keys, entry.id, prior)).bytes : null;
    // No version in common, on a device with no finished sync behind this history (it lost it, or is joining with
    // its own copy) or one away past the server's 30 days: nothing says this device's file is the later one, and
    // the server's is what every other device already agrees on. The server's stands whole and this device's is
    // set aside (F2163: a phone whose history was cleared sent its old files over newer ones everywhere). Two
    // devices in step that each made the same new file keep the rule below: the later sync's stands.
    const stale = !base && !!local && !!bytes && !appendOnly(path) && (!!was?.blob || !d.state.lastComplete);
    const merged = stale ? { bytes, conflict: false } : merge(path, base, local, bytes);
    // Only checkpoint additions. A shorter result could already be a prefix of
    // the old file, so matching it would not prove the replacement landed.
    // Set aside first: a crash after it only sets the same copy aside again.
    if (stale) await d.files.keep(path, local);
    if (!stale && was && local && merged.bytes && merged.bytes.length > local.length) {
      was.replacing = { next, size: merged.bytes.length, hash: await hashOf(merged.bytes), conflict: merged.conflict };
      await d.checkpoint?.();
    }
    if (!(await put(d, path, merged.bytes, local, result))) {
      if (was) delete was.replacing;
      return false;
    }
    accept(next, merged.conflict);
    if (stale) (result.replaced ??= []).push(path);
  } else {
    if (localHash !== theirHash && !(await put(d, path, bytes, local, result))) return false;
    accept(next);
  }
  return true;
}

/** False when the file changed here meanwhile: the version isn't taken, so the next sync merges again. */
async function put(d: Device, path: string, bytes: Uint8Array | null, before: Uint8Array | null, result: Result): Promise<boolean> {
  // A file written where none was can be a lost folder made again: no sign the folder is there (folderLost).
  if (bytes && !before && !d.state.unsure?.includes(path)) (d.state.unsure ??= []).push(path);
  try {
    if (bytes) await d.files.write(path, bytes, before);
    else if (before) await d.files.remove(path, before);
    else return true;
  } catch (e) {
    if (e instanceof Changed) {
      result.pending = true;
      return false;
    }
    throw e;
  }
  result.changed++;
  return true;
}

/** Sends every file that changed here since it last synced, deletes first, so one the server refuses for room
 *  never holds back the rest. False when all went (or were refused); true when another device won a race and its
 *  version was merged here, to send again. */
async function push(d: Device, result: Result): Promise<boolean> {
  const list = await d.files.list();
  folderLost(d.state, list);
  const here = new Map<string, string>();
  for (const path of list.filter(synced)) here.set(await fileId(d.keys, path), path);
  const gone = Object.entries(d.state.files).filter(([id, f]) => f.hash !== null && !here.has(id)).map(([id]) => id);
  let again = false;
  for (const id of [...gone, ...here.keys()]) {
    if (heldBack(result).ids.has(id)) continue;
    const path = here.get(id);
    let bytes: Uint8Array | null = null;
    try {
      bytes = path ? await d.files.read(path) : null;
    } catch (e) {
      if (!(e instanceof Away)) throw e;
      result.pending = true;
      continue;
    }
    // A listed file can disappear during an earlier upload. The same edit can
    // also create a source this list misses. Only a fresh listing confirms a deletion.
    if (path && bytes === null) {
      result.pending = true;
      continue;
    }
    // A picture here as text (one an iPhone sent so): healed in place, then sent as its bytes.
    const clean = bytes && path ? pictureBytes(path, bytes) : bytes;
    if (clean !== bytes) {
      if (!(await put(d, path!, clean, bytes, result))) continue;
      bytes = clean;
    }
    const hash = bytes ? await hashOf(bytes) : null;
    const was = d.state.files[id];
    if ((was?.hash ?? null) === hash) continue;
    const sealed = bytes && path ? await seal(d.keys, id, path, bytes) : null;
    if (sealed && sealed.byteLength > MAX_FILE) {
      result.refused = TOO_BIG;
      continue;
    }
    const res = await d.remote.put(id, was?.version ?? 0, sealed, sealed?.byteLength ?? 0);
    if (res.ok) {
      remember(d.state, id, was);
      d.state.files[id] = { path: path ?? was!.path, version: res.entry.version, blob: res.entry.blob, hash };
      // Its own write, next in the log: nothing lies between, so the next pull needn't fetch it back, and the live
      // line's news of it is no news here (live.ts).
      if (res.entry.seq === d.state.seq + 1) d.state.seq = res.entry.seq;
    } else if ("current" in res) {
      await take(d, res.current, result);
      again = true;
    } else result.refused = res.refused;
  }
  return again;
}
