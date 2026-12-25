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

/** A file and the exact version this device last saw. */
export interface FileBase {
  id: string;
  base: number;
}

export interface Replacement extends FileBase {
  sealed: Uint8Array;
}

export type Put = { ok: true; entry: Entry } | Rejected;
export type Replaced = { ok: true; entries: Entry[] } | Rejected;
export type Rejected =
  /** Another device wrote first: `current` is the server's newest version, to merge with. */
  | { ok: false; current: Entry }
  /** The server won't keep it (the library is over its room): said in words to show. */
  | { ok: false; refused: string; room?: true };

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
  changes(since: number): Promise<{ entries: Entry[]; seq: number; log?: string; canReplace?: boolean }>;
  /** A missing version rejects with SyncError status 404. Other failures are retried. */
  blob(name: string): Promise<Uint8Array>;
  /** A new version of a file made from version `base` (0 for a file the device never saw), or its delete. */
  put(id: string, base: number, sealed: Uint8Array | null, size: number): Promise<Put>;
  /** Publish every replacement and removal in one step. Only on a log with canReplace. */
  replace?(files: Replacement[], sources: FileBase[]): Promise<Replaced>;
  /** The replaced and deleted versions the server still keeps, newest replaced first: what a restore can bring
   *  back (restore.ts). Absent on a server from before it listed them. */
  versions?(): Promise<Old[]>;
}

/** The library's files on this device, by path from the library's root. A write or remove passes the file as sync
 *  last read it (`before`, null when it wasn't there): a device whose own writes can land meanwhile (the Mac's app,
 *  an agent) refuses with `Changed` when the file no longer is that, and the next sync merges the newer edit. */
export interface Files {
  caseSensitive?: boolean;
  list(): Promise<string[]>;
  read(path: string): Promise<Uint8Array | null>;
  write(path: string, bytes: Uint8Array, before: Uint8Array | null): Promise<void>;
  remove(path: string, before: Uint8Array | null): Promise<void>;
  /** When another name cannot be written alongside this one, hold its bytes locally
   *  until that write succeeds. On disk this also works when there is no room to copy. */
  displace?(path: string, before: Uint8Array, id: string, saved?: (path: string) => void): Promise<(landed: boolean) => Promise<string | undefined>>;
  /** Did this original survive under a new spelling of its parent directory? */
  retained?(path: string, identity: string): boolean;
  /** Put back an interrupted rename before checking the library or asking the server. */
  resumeMoves?(state: State, saved: (path: string) => void): Promise<void>;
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
const MANY = 10;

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
  /** Expected versions of a move whose acknowledgement may not have arrived. */
  sending?: Record<string, { version: number; hash: string | null }>;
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
  /** Uploaded separately while the old name still awaited removal. Only this version is protected. */
  provisional?: true;
  /** A new file cannot prove the old folder survived. Keep this through checkpoints and retries. */
  newArrival?: true;
  /** Only for an original relinked under a different spelling of the same folder. */
  retained?: string;
}

function trackedVersion(was: SyncedFile | undefined, next: SyncedFile): SyncedFile {
  if (next.hash !== null && next.path.includes("/") && (was?.hash == null || was.newArrival)) {
    return { ...next, newArrival: true };
  }
  return next;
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
/** Both file IDs and their versions must fit in a single request URL. */
export const MAX_REPLACEMENT_FILES = 128;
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
    || (state.sending !== undefined && (!state.sending || typeof state.sending !== "object" || Array.isArray(state.sending)
      || Object.values(state.sending).some((v) => !v || !Number.isSafeInteger(v.version) || v.version < 1
        || (v.hash !== null && typeof v.hash !== "string"))))
    || Object.values(state.files).some((f) => !f || typeof f.path !== "string" || !Number.isSafeInteger(f.version)
      || (f.provisional !== undefined && (f.provisional !== true || !f.hash || !f.blob))
      || (f.newArrival !== undefined && f.newArrival !== true)
      || (f.retained !== undefined && typeof f.retained !== "string")
      || (f.hash !== null && typeof f.hash !== "string") || (f.blob !== null && typeof f.blob !== "string"))) throw new Error(UNREADABLE_HISTORY);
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
  /** Local recovery paths for edits made while a move held an open file aside. */
  savedEdits?: string[];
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
const held = new WeakMap<Result, { ids: Set<string>; names?: Set<string>; problem?: string }>();
const heldBack = (result: Result) => held.get(result) ?? held.set(result, { ids: new Set() }).get(result)!;

/** Rounds of pull then push before giving up for now; each lost race means another device wrote in between. */
const ROUNDS = 5;

/** A missing file normally means a deletion. A missing library must never empty the other devices. */
async function checkLibrary(device: Device, listing?: string[]) {
  const known = Object.values(device.state.files).filter((f) => f.hash !== null);
  const settings = known.some((f) => f.path === SETTINGS);
  const inFolders = known.filter((f) => f.path.includes("/"));
  if (!settings && inFolders.length < MANY) return;
  const listed = new Set(listing ?? await device.files.list());
  if (settings && !listed.has(SETTINGS)) throw new Error(LIBRARY_GONE);
  // A pull may add a note to a folder that just disappeared. Only surviving originals count
  // when there were enough to protect. Deletions accepted from the peer already have a null hash.
  const originals = inFolders.filter((f) => !f.newArrival);
  const protectedFiles = originals.length >= MANY ? originals : inFolders;
  if (protectedFiles.length >= MANY && !protectedFiles.some((f) => listed.has(f.path)
      || (f.retained && device.files.retained?.(f.path, f.retained)))) throw new Error(LIBRARY_GONE);
  // An interrupted first pull or a competing edit can take a library past ten. If no set
  // was big enough to protect before, start the next pull from all the files now known.
  if (!listing && originals.length < MANY) {
    for (const file of inFolders) if (file.newArrival) delete file.newArrival;
  }
}

const savedCopy = (result: Result) => (path: string) => { (result.savedEdits ??= []).push(path); };

/** Brings this device and the server into step. `state` is changed in place: save it after, even on a throw. */
export async function sync(device: Device): Promise<Result> {
  const result: Result = { conflicts: [], changed: 0 };
  try {
    return await transfer(device, result);
  } catch (e) {
    // A local recovery can succeed before the first network call. Do not lose its
    // location when an offline error would otherwise leave the result unreported.
    if (!result.savedEdits?.length) throw e;
    const where = result.savedEdits.length === 1 ? result.savedEdits[0] : ".ore/conflicts";
    const message = `Saved your edits in ${where}. ${e instanceof Error ? e.message : e}`;
    if (e instanceof SyncError) throw new SyncError(message, e.status);
    throw new Error(message, { cause: e });
  }
}

async function transfer(device: Device, result: Result): Promise<Result> {
  await device.files.resumeMoves?.(device.state, savedCopy(result));
  for (let round = 0; round < ROUNDS; round++) {
    // Stop before any pull can make a lost folder look alive. `ore init` writes only top-level files.
    await checkLibrary(device);
    const canReplace = await pull(device, result);
    // The next upload can replace the server's only current pointer to the other note. Keep it locally
    // before that PUT: after a lost reply, a fresh pull would see only our own edit (F1640).
    if (result.conflicts.some(notePath)) await device.checkpoint?.();
    const again = await push(device, result, canReplace);
    if (!again) break;
    if (round === ROUNDS - 1) result.pending = true;
  }
  // Show one actionable path at a time, alongside any server refusal.
  const problem = held.get(result)?.problem;
  if (problem) result.refused = result.refused ? `${problem} ${result.refused}` : problem;
  if (!result.pending) delete result.pending;
  if (!result.pending && !result.refused) {
    // The originals can disappear while a final upload is in flight, even when the
    // scan saw no deletions. Check before a new arrival can count as a survivor.
    const arrivals = Object.values(device.state.files).filter((file) => file.newArrival);
    if (arrivals.length) await checkLibrary(device);
    for (const file of arrivals) delete file.newArrival;
    device.state.lastComplete = Date.now();
  }
  return result;
}

async function pull(d: Device, result: Result): Promise<boolean> {
  const { entries, seq, log, canReplace } = await d.remote.changes(d.state.seq);
  // The server's log started again (it was emptied): take its whole log with no versions in common. A file another
  // device already sent again stands, this device's copy of it is set aside if it differs, and the rest is sent.
  // A state from before logs had ids, or a log behind this device's, counts as one that started again too.
  if ((log && log !== d.state.log && (d.state.log || d.state.seq > 0)) || seq < d.state.seq) {
    d.state.seq = 0;
    d.state.files = {};
    delete d.state.notes;
    delete d.state.sending;
    delete d.state.lastComplete;
    d.state.log = log;
    return pull(d, result);
  }
  d.state.log = log;
  // A peer might not be able to store the replacement. Try incoming files before
  // applying known removals, even if the new path was edited again and now sorts
  // after the removal. Never checkpoint past the earliest outstanding entry.
  const removals = entries.filter((e) => !e.blob && d.state.files[e.id]?.hash != null && d.state.files[e.id]!.version < e.version);
  const delayed = new Set(removals);
  const originals = Object.entries(d.state.sending ?? {})
    .filter(([, file]) => file.hash === null).map(([id]) => d.state.files[id]?.path);
  // Undo can have put the originals back. If nothing came back, an absent
  // destination still needs to be downloaded after the lost reply.
  const current = originals.length ? new Set(await d.files.list()) : undefined;
  const earlier: Incoming = { removals, restored: !!current && originals.every((p) => !!p && current.has(p)), displaced: new Map() };
  // A separate upload may already be behind the cursor when the removal reply is lost.
  // Recover just that version if neither name survived locally. A peer's later change wins.
  if (current && !earlier.restored) {
    const changed = new Set(entries.map((e) => e.id));
    for (const [id, proposed] of Object.entries(d.state.sending!)) {
      const file = d.state.files[id];
      if (!file?.provisional || proposed.version !== file.version || proposed.hash !== file.hash || changed.has(id) || current.has(file.path)) continue;
      const saved = await open(d.keys, id, await d.remote.blob(file.blob!));
      if (!plain(saved.path) || saved.path !== file.path) throw new Error(UNREADABLE_HISTORY);
      if (!(await put(d, file.path, saved.bytes, null, result))) return false;
    }
  }
  const first = removals[0]?.seq ?? Infinity;
  let upTo = seq;
  let done = 0;
  let complete = false;
  try {
    for (const entry of entries) {
      if (delayed.has(entry)) continue;
      if (!(await take(d, entry, result, earlier))) upTo = Math.min(upTo, entry.seq - 1);
      else if (upTo === seq && entry.seq < first) d.state.seq = Math.max(d.state.seq, entry.seq);
      await d.progress?.(++done, entries.length);
    }
    complete = upTo === seq;
  } finally {
    await settleMoves(d, earlier.displaced, complete, result);
  }
  const blocked = !complete;
  // On the phone an in-memory write isn't durable until the disk save finishes.
  if (removals.length && !blocked && entries.some((e) => e.blob)) await d.checkpoint?.();
  for (const entry of removals) {
    if (blocked && d.state.files[entry.id]!.version < entry.version) {
      heldBack(result).ids.add(entry.id);
      upTo = Math.min(upTo, entry.seq - 1);
    } else if (!(await take(d, entry, result))) upTo = Math.min(upTo, entry.seq - 1);
    else if (upTo === seq) d.state.seq = Math.max(d.state.seq, entry.seq);
    await d.progress?.(++done, entries.length);
  }
  d.state.seq = Math.max(d.state.seq, upTo);
  if (upTo === seq) delete d.state.sending;
  return canReplace === true;
}

interface Incoming {
  removals: Entry[];
  restored: boolean;
  displaced: Map<string, Displaced>;
}

interface Displaced {
  was: State["files"][string];
  occupied?: boolean;
  removed: SyncedFile;
  finish(landed: boolean): Promise<string | undefined>;
}

const spelling = (path: string) => path.normalize("NFD").toUpperCase();

/** Let the regular merge decide if the local edit wins. If the original
 *  actually moves aside, hold its deletion until the replacements land. */
async function makeRoom(d: Device, prior: Entry, result: Result, displaced: Incoming["displaced"]) {
  const was = d.state.files[prior.id]!;
  let finish: Displaced["finish"] | undefined;
  const remove: Files["remove"] = async (name, before) => {
    if (!before) return;
    if (d.files.displace) finish = await d.files.displace(name, before, prior.id, savedCopy(result));
    else {
      await d.files.remove(name, before);
      finish = async (landed) => {
        if (landed) return;
        try { await d.files.write(name, before, null); }
        catch (e) { if (!(e instanceof Changed)) throw e; }
      };
    }
  };
  const accepted = await take({ ...d, files: { ...d.files, remove } }, prior, result);
  if (finish) {
    // A checkpoint of another file's merge can run before this move finishes.
    displaced.set(prior.id, { was, removed: d.state.files[prior.id]!, finish });
    d.state.files[prior.id] = was;
  }
  return accepted;
}

/** A folder changing case can displace several files before even the first
 *  arrives. On failure put back every original that can still fit. */
async function settleMoves(d: Device, displaced: Incoming["displaced"], complete: boolean, result: Result) {
  let error: unknown;
  for (const [id, step] of displaced) {
    const landed = complete || !!step.occupied;
    if (landed) d.state.files[id] = step.removed;
    else {
      result.changed--;
      (heldBack(result).names ??= new Set()).add(spelling(step.was.path));
    }
    // Each takes the same lock. Attempt the others even if one fails.
    try {
      const identity = await step.finish(landed);
      if (identity) step.was.retained = identity;
    } catch (e) { error ??= e; }
  }
  if (error) throw error;
}

/** One version another device synced, written here, merged with any change made here since. False when it wasn't
 *  taken, to try again next sync. */
async function take(d: Device, entry: Entry, result: Result, earlier?: Incoming): Promise<boolean> {
  try {
    if (!(await takeFile(d, entry, result, earlier))) return false;
    if (entry.blob && earlier?.displaced.size) {
      const path = spelling(d.state.files[entry.id]!.path);
      for (const step of earlier.displaced.values()) {
        const old = spelling(step.was.path);
        if (old === path || old.startsWith(path + "/") || path.startsWith(old + "/")) step.occupied = true;
      }
    }
    return true;
  } catch (e) {
    if (!(e instanceof BlockedPath)) throw e;
    heldBack(result).ids.add(entry.id);
    heldBack(result).problem ??= e.message;
    result.pending = true;
    return false;
  }
}

async function takeFile(d: Device, entry: Entry, result: Result, earlier?: Incoming): Promise<boolean> {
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
    d.state.files[entry.id] = was
      ? trackedVersion(was, { path: was.path, version: entry.version, blob: was.blob, hash: was.hash })
      : { path: "", version: entry.version, blob: entry.blob, hash: null };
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
    was = d.state.files[entry.id] = trackedVersion(was, file);
  };
  // A reply may have been lost after the server committed a move. The file that
  // exists now can be a newer edit or the result of Undo, even with the same bytes.
  const own = d.state.sending?.[entry.id];
  const justSent = own?.version === entry.version && own.hash === sent;
  if (justSent && (!theirs || earlier?.restored)) return (accept(next), true);
  // A delete of a file this device never had: kept, so its next version here is made from this one.
  if (!path) return (accept(next), true);
  if (theirs && earlier) {
    // A file and its new spelling can name the very same file on a Mac. Remove
    // only that obstruction first, with the new bytes already open on this device.
    for (const prior of earlier.removals) {
      const old = d.state.files[prior.id]!;
      if (old.version >= prior.version || earlier.displaced.has(prior.id) || !collides(old.path, path, d.files.caseSensitive)) continue;
      if (!(await makeRoom(d, prior, result, earlier.displaced))) {
        heldBack(result).ids.add(entry.id);
        return false;
      }
    }
  }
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
  if (justSent && local) return (accept(next), true);
  // The peer removed an apparent duplicate while both names were visible. Keep this edit
  // pending unless our removal landed first (its reply may have been lost). A later version
  // belongs to the peer, so its deletion still applies.
  if (!theirs && was?.provisional && entry.version === was.version + 1 && local) {
    const finished = own && Object.entries(d.state.sending!).every(([id, v]) => v.hash !== null || (d.state.files[id]?.version ?? 0) >= v.version);
    if (!finished) return (accept(next), true);
  }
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

/** On a Mac one path may be the other file, or a folder required by the other
 *  file. A change to a parent's spelling also needs the old directory empty first. */
function collides(a: string, b: string, caseSensitive = false) {
  const left = a.split("/"), right = b.split("/");
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i] === right[i]) continue;
    return caseSensitive
      ? left[i]!.normalize("NFD") === right[i]!.normalize("NFD")
      : spelling(left[i]!) === spelling(right[i]!);
  }
  return true;
}

interface Upload extends Replacement {
  path: string;
  hash: string;
}

async function readHere(d: Device, path: string, result: Result) {
  try {
    const bytes = await d.files.read(path);
    if (bytes) return bytes;
  } catch (e) {
    if (!(e instanceof Away)) throw e;
  }
  result.pending = true;
  return null;
}

async function changedFile(d: Device, id: string, path: string, result: Result): Promise<Upload | null> {
  const bytes = await readHere(d, path, result);
  if (!bytes) return null;
  // A picture here as text (one an iPhone sent so): healed in place, then sent as its bytes.
  const clean = pictureBytes(path, bytes);
  if (clean !== bytes && !(await put(d, path, clean, bytes, result))) return null;
  const hash = await hashOf(clean);
  const was = d.state.files[id];
  if (was?.hash === hash) return null;
  const sealed = await seal(d.keys, id, path, clean);
  if (sealed.byteLength > MAX_FILE) {
    result.refused = TOO_BIG;
    return null;
  }
  return { id, base: was?.version ?? 0, path, hash, sealed };
}

function sent(d: Device, entry: Entry, upload?: Pick<Upload, "path" | "hash">) {
  const was = d.state.files[entry.id];
  remember(d.state, entry.id, was);
  d.state.files[entry.id] = trackedVersion(was, {
    path: upload?.path ?? was!.path, version: entry.version, blob: entry.blob, hash: upload?.hash ?? null,
  });
  if (entry.seq === d.state.seq + 1) d.state.seq = entry.seq;
}

/** Did the scan that authorized a deletion survive the wait for the server? */
async function unchanged(d: Device, here: Map<string, string>, updates: Map<string, string>, result: Result) {
  for (const [id, hash] of updates) {
    const bytes = await readHere(d, here.get(id)!, result);
    if (!bytes || (await hashOf(bytes)) !== hash) return false;
  }
  const fresh = (await d.files.list()).filter(synced);
  await checkLibrary(d, fresh);
  const paths = new Set(here.values());
  return fresh.length === paths.size && fresh.every((path) => paths.has(path));
}

/** Renaming and editing can change every byte. Commit the new files and the missing
 *  names together when the log supports it. Older services get the uploads first. */
async function push(d: Device, result: Result, canReplace: boolean): Promise<boolean> {
  const here = new Map<string, string>();
  const listing = await d.files.list();
  for (const path of listing.filter(synced)) here.set(await fileId(d.keys, path), path);
  const { ids: held, names } = heldBack(result);
  const gone = Object.entries(d.state.files).filter(([id, f]) => f.hash !== null && !here.has(id) && !held.has(id));
  if (gone.length) await checkLibrary(d, listing);

  const updates = new Map<string, string>();
  const batch: Upload[] = [];
  // An older service can briefly expose two names. If the peer removes the
  // apparent duplicate meanwhile, the local move is still an unsynced edit.
  const provisional = new Set<string>();
  const before = d.state.seq;
  let size = 0;
  let again = false;
  const rejected = async (res: Rejected) => {
    if ("current" in res) {
      await take(d, res.current, result);
      again = true;
    } else result.refused = res.refused;
  };
  const upload = async (file: Upload) => {
    const res = await d.remote.put(file.id, file.base, file.sealed, file.sealed.byteLength);
    if (!res.ok) return rejected(res);
    sent(d, res.entry, file);
    if (gone.length) {
      d.state.files[file.id]!.provisional = true;
      provisional.add(file.id);
    }
  };
  for (const [id, path] of here) {
    if (held.has(id) || names?.has(spelling(path))) continue;
    const file = await changedFile(d, id, path, result);
    if (!file) {
      const prior = d.state.files[id];
      if (prior?.provisional) {
        if (!gone.length) delete prior.provisional;
        else provisional.add(id);
      }
      continue;
    }
    if (gone.length) {
      updates.set(id, file.hash);
      if (canReplace && d.remote.replace && batch.length + gone.length < MAX_REPLACEMENT_FILES && size + file.sealed.length <= MAX_FILE) {
        batch.push(file);
        size += file.sealed.length;
        continue;
      }
      if (gone.some(([, f]) => collides(f.path, path))) {
        result.refused = `Ore Sync is waiting for “${path}”. Give it a distinct name, then sync again.`;
        continue;
      }
    }
    await upload(file);
  }
  if (!gone.length || again) return again;
  const sendEdits = async () => {
    for (const file of batch) if (d.state.files[file.id]?.hash != null) await upload(file);
  };
  if (result.pending || result.refused) {
    await sendEdits();
    return again;
  }

  let confirmed = 0;
  if (provisional.size) {
    const latest = await d.remote.changes(before);
    const versions = new Map(latest.entries.map((e) => [e.id, e.blob]));
    if (latest.log !== d.state.log || latest.seq < d.state.seq) return true;
    for (const id of provisional) {
      const f = d.state.files[id]!;
      // Fresh uploads must appear in this delta. An earlier held upload must not have changed.
      if ((updates.has(id) || versions.has(id)) && versions.get(id) !== f.blob) return true;
      updates.set(id, f.hash!);
    }
    confirmed = latest.seq;
  }
  const sources = gone.map(([id, f]) => ({ id, base: f.version }));
  // A lost acknowledgement can be followed by Finder Undo before the next pull.
  // Save enough to recognize our own writes without storing any note text.
  d.state.sending = Object.fromEntries([
    ...sources.map(({ id, base }) => [id, { version: base + 1, hash: null }]),
    ...batch.map(({ id, base, hash }) => [id, { version: base + 1, hash }]),
    ...[...provisional].map((id) => [id, { version: d.state.files[id]!.version, hash: updates.get(id)! }]),
  ]);
  await d.checkpoint?.();
  if (!(await unchanged(d, here, updates, result))) {
    delete d.state.sending;
    return !result.pending;
  }

  if (batch.length) {
    const files = batch.map(({ id, base, sealed }) => ({ id, base, sealed }));
    const res = await d.remote.replace!(files, sources);
    delete d.state.sending;
    if (res.ok) {
      for (const [i, entry] of res.entries.entries()) {
        sent(d, entry, i < sources.length ? undefined : batch[i - sources.length]);
        if (provisional.size && entry.seq !== ++confirmed) again = true;
      }
    } else {
      await rejected(res);
      // On a full library, existing small edits still make progress. A new
      // destination must not become a second visible copy of a possible move.
      if ("refused" in res && res.room && batch.length > 1) await sendEdits();
      return again;
    }
  } else {
    for (const { id, base } of sources) {
      const res = await d.remote.put(id, base, null, 0);
      if (!res.ok) { await rejected(res); break; }
      sent(d, res.entry);
      if (provisional.size && res.entry.seq !== ++confirmed) { again = true; break; }
    }
    delete d.state.sending;
  }
  if (again || result.refused) return again;
  for (const id of provisional) delete d.state.files[id]!.provisional;
  return !(await unchanged(d, here, updates, result));
}
