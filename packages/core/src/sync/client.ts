import { fileId, hashOf, open, seal, type Keys } from "./crypto.ts";
import { merge } from "./merge.ts";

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

export type Put =
  | { ok: true; entry: Entry }
  /** Another device wrote first: `current` is the server's newest version, to merge with. */
  | { ok: false; current: Entry }
  /** The server won't keep it (the library is over its room): said in words to show. */
  | { ok: false; refused: string };

/** The library's log on Ore Sync, as a device sees it. */
export interface Remote {
  /** The newest entry of each file changed after `since`, oldest first, the log's head, and the log's own id, which
   *  changes when the server's log starts again (emptied). */
  changes(since: number): Promise<{ entries: Entry[]; seq: number; log?: string }>;
  blob(name: string): Promise<Uint8Array>;
  /** A new version of a file made from version `base` (0 for a file the device never saw), or its delete. */
  put(id: string, base: number, sealed: Uint8Array | null, size: number): Promise<Put>;
}

/** The library's files on this device, by path from the library's root. A write or remove passes the file as sync
 *  last read it (`before`, null when it wasn't there): a device whose own writes can land meanwhile (the Mac's app,
 *  an agent) refuses with `Changed` when the file no longer is that, and the next sync merges the newer edit. */
export interface Files {
  list(): Promise<string[]>;
  read(path: string): Promise<Uint8Array | null>;
  write(path: string, bytes: Uint8Array, before: Uint8Array | null): Promise<void>;
  remove(path: string, before: Uint8Array | null): Promise<void>;
}

/** A file changed on this device while sync was writing it: left as it is, for the next sync. */
export class Changed extends Error {}

/** What a device keeps between runs, per device (in `.ore/`, which never syncs): the last log entry it took, and
 *  each file as it last synced. `hash` null is a file that isn't there. */
export interface State {
  /** The server log this state is of (`changes`' `log`). */
  log?: string;
  seq: number;
  files: Record<string, { path: string; version: number; blob: string | null; hash: string | null }>;
}

/** The biggest sealed file Ore Sync takes: Cloudflare refuses a request body over 100 MB before Ore sees it. */
export const MAX_FILE = 100 * 1024 * 1024;
export const TOO_BIG = "A file over 100 MB is too big for Ore Sync, so it stays on this device.";

export const emptyState = (): State => ({ seq: 0, files: {} });

/** What stays on each device and never syncs (D78.6): the index, the device's own settings and logs, git. */
export const synced = (path: string) => !/^(\.index|\.ore|\.git)(\/|$)/.test(path) && !/(^|\/)\.DS_Store$/.test(path);

export interface Result {
  /** Files both devices changed in the same place: this device's edit is in the file, the other is a version. */
  conflicts: string[];
  /** Why some changes weren't sent (the server's words), when they weren't. */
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
}

/** Rounds of pull then push before giving up for now; each lost race means another device wrote in between. */
const ROUNDS = 5;

/** Brings this device and the server into step. `state` is changed in place: save it after, even on a throw. */
export async function sync(device: Device): Promise<Result> {
  const result: Result = { conflicts: [], changed: 0 };
  for (let round = 0; round < ROUNDS; round++) {
    await pull(device, result);
    const again = await push(device, result);
    result.pending = again || result.pending;
    if (!again) break;
  }
  if (!result.pending) delete result.pending;
  return result;
}

async function pull(d: Device, result: Result) {
  const { entries, seq, log } = await d.remote.changes(d.state.seq);
  // The server's log started again (it was emptied): take its whole log with no versions in common, so this
  // device's files stand, any of theirs that differ stay versions, and everything here is sent again.
  // A state from before logs had ids, or a log behind this device's, counts as one that started again too.
  if ((log && log !== d.state.log && (d.state.log || d.state.seq > 0)) || seq < d.state.seq) {
    d.state.seq = 0;
    d.state.files = {};
    d.state.log = log;
    return pull(d, result);
  }
  d.state.log = log;
  for (const entry of entries) await take(d, entry, result);
  d.state.seq = Math.max(d.state.seq, seq);
}

/** One version another device synced, written here, merged with any change made here since. */
async function take(d: Device, entry: Entry, result: Result) {
  const was = d.state.files[entry.id];
  if (was && was.version >= entry.version) return;
  const theirs = entry.blob ? await open(d.keys, entry.id, await d.remote.blob(entry.blob)) : null;
  const path = theirs?.path ?? was?.path;
  const theirHash = theirs ? await hashOf(theirs.bytes) : null;
  const keep = (p: string) => (d.state.files[entry.id] = { path: p, version: entry.version, blob: entry.blob, hash: theirHash });
  // A delete of a file this device never had: kept, so its next version here is made from this one.
  if (!path) return void keep("");
  const local = await d.files.read(path);
  const localHash = local ? await hashOf(local) : null;
  if (localHash !== theirHash && localHash !== (was?.hash ?? null)) {
    // Changed here too: merge from the version both started from, which the server still keeps.
    // One the server no longer keeps (a device offline past its 30 days) merges as having none.
    const base = was?.blob ? await d.remote.blob(was.blob).then((b) => open(d.keys, entry.id, b).then((f) => f.bytes), () => null) : null;
    const merged = merge(path, base, local, theirs?.bytes ?? null);
    if (!(await put(d, path, merged.bytes, local, result))) return;
    if (merged.conflict) result.conflicts.push(path);
  } else if (localHash !== theirHash && !(await put(d, path, theirs?.bytes ?? null, local, result))) return;
  keep(path);
}

/** False when the file changed here meanwhile: the version isn't taken, so the next sync merges again. */
async function put(d: Device, path: string, bytes: Uint8Array | null, before: Uint8Array | null, result: Result): Promise<boolean> {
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
  const here = new Map<string, string>();
  for (const path of (await d.files.list()).filter(synced)) here.set(await fileId(d.keys, path), path);
  const gone = Object.entries(d.state.files).filter(([id, f]) => f.hash !== null && !here.has(id)).map(([id]) => id);
  let again = false;
  for (const id of [...gone, ...here.keys()]) {
    const path = here.get(id);
    const bytes = path ? await d.files.read(path) : null;
    const hash = bytes ? await hashOf(bytes) : null;
    const was = d.state.files[id];
    if ((was?.hash ?? null) === hash) continue;
    const sealed = bytes && path ? await seal(d.keys, id, path, bytes) : null;
    if (sealed && sealed.byteLength > MAX_FILE) {
      result.refused = TOO_BIG;
      continue;
    }
    const res = await d.remote.put(id, was?.version ?? 0, sealed, sealed?.byteLength ?? 0);
    if (res.ok) d.state.files[id] = { path: path ?? was!.path, version: res.entry.version, blob: res.entry.blob, hash };
    else if ("current" in res) {
      await take(d, res.current, result);
      again = true;
    } else result.refused = res.refused;
  }
  return again;
}
