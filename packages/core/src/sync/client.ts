import { fileId, hashOf, open, seal, type Keys } from "./crypto.ts";
import { appendOnly, merge, unionLog } from "./merge.ts";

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
  /** The server won't keep it (the library is over its room): said in words to show. `wait`: nor anything else for
   *  now (past an hour's writes), so the push stops until a later sync. */
  | { ok: false; refused: string; wait?: true };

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
/** The folders he is asked about when they are found empty. */
export const FOLDERS = ["items", "cards", "skills"];
/** Nothing in Ore deletes a review or session log, so one that is missing was lost: it always comes back. */
const isLog = (path: string) => /^(reviews|sessions)\//.test(path) && appendOnly(path);
/** Files in folders that, all gone at once, mean the folder was lost and not that he deleted them. */
const MANY = 10;

/** A main folder that held ten or more files and now holds none of them: `count` sources, exercises or files. */
export interface Emptied {
  folder: string;
  count: number;
}
/** What he said of them, for one sync: he deleted them himself, or they are to come `back` from the server. */
export interface Answer {
  folders: string[];
  back?: boolean;
}
/** In a main folder however it is spelled: on a Mac's disk Cards/ is cards/. */
const inside = (folder: string) => (path: string) => path.toLowerCase().startsWith(folder + "/");
/** With one such folder, every main folder that lost all its files, however few: he is asked about them together. One
 *  source alone can be ten files, and deleting it is an ordinary thing to do. */
async function emptied(known: State["files"][string][], listed: Set<string>, same: (f: SyncedFile, path?: string) => Promise<boolean | undefined>, asks: boolean): Promise<Emptied[]> {
  const names = new Set([...listed].map((p) => p.toLowerCase()));
  const here = (f: SyncedFile) => names.has(f.path.toLowerCase());
  const gone: Emptied[] = [];
  for (const folder of FOLDERS) {
    const all = known.filter((f) => inside(folder)(f.path));
    // Asked already, he may be copying them back by hand: the question stands until the last one is here.
    const asked = all.some((f) => f.lost === "asked" && !here(f));
    if (all.every((f) => f.lost === "back" || f.lost === "drop" || here(f))) continue;
    // Only a file as it synced shows the folder is still his. One made since the loss doesn't, also by an old name: a
    // skill's note is made again by the first words he types.
    let his = false;
    // Ore writes the same `.skill` beside each note it begins, so that one says nothing.
    for (const f of all) if (!asked && !his && here(f) && !f.path.endsWith("/.skill")) his = (await same(f)) !== false;
    // A skill's folder moved into a group folder in Finder, its mark (the skill's id) and its note as they were: no loss either.
    if (folder === "skills" && !asked && !his) {
      const old = new Set(all.map((f) => f.path)), note = (mark: string) => mark.replace(/\.skill$/, "notes.md");
      for (const p of [...listed].filter((p) => inside(folder)(p) && !old.has(p) && p.endsWith("/.skill")))
        for (const f of all) if (!his && !here(f) && f.path.endsWith("/.skill") && (await same(f, p))) {
          const words = all.find((n) => n.path === note(f.path));
          his = !!words && (await same(words, note(p))) === true;
        }
    }
    if (his) continue;
    const files = all.filter((f) => !here(f)).map((f) => f.path);
    // By source and by exercise: one whose log alone is missing counts too.
    const name = (p: string) => (folder === "items" ? p.split("/").slice(0, 3).join("/") : folder === "cards" ? p.replace(/(\.variants)?\.[^./]+$/, "") : p);
    const count = new Set(files.map(name)).size;
    asks ||= asked || (all.length >= MANY && count > 1);
    gone.push({ folder, count });
  }
  return asks ? gone : [];
}
/** "40 exercises and 12 sources". */
export const emptiedNames = (gone: Emptied[]) =>
  new Intl.ListFormat("en").format(gone.map(({ folder, count }) => `${count.toLocaleString("en-US")} ${folder === "items" ? "source" : folder === "cards" ? "exercise" : "file"}${count === 1 ? "" : "s"}${folder === "items" || folder === "cards" ? "" : ` in ${folder}`}`));
export const emptiedText = (gone: Emptied[]) =>
  `${emptiedNames(gone)} ${gone.length === 1 && gone[0]!.count === 1 ? "is" : "are"} gone from this device’s library. Sync is paused, so your other devices keep them. Put them back, or delete them everywhere.`;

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
  /** What this sync has to say, kept until it ends: cut off, the next one says it. */
  unsaid?: Pick<Result, "conflicts" | "replaced">;
  files: Record<string, SyncedFile & {
    /** Before replacing a file, record which version the merged bytes will include. */
    replacing?: { next: SyncedFile; size: number; hash: string; conflict: boolean };
    /** Each send whose answer was lost: the hash of the sealed file, null for a delete. The server may have taken it, or
     *  take it yet, so the file is sent again until an answer comes. */
    unsure?: (string | null)[];
    /** Gone from here with its whole folder, so its absence is no delete: he is being asked, or he answered. "back" is
     *  still to come from the server, "drop" is to be deleted everywhere. */
    lost?: "asked" | "back" | "drop";
    /** With "back": here again by his own hand, with other words than synced. With "asked": seen here again as it synced.
     *  On the settings: they outlived the loss. */
    own?: boolean;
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
      || (f.hash !== null && typeof f.hash !== "string") || (f.blob !== null && typeof f.blob !== "string"))) throw new Error(UNREADABLE_HISTORY);
  return state;
}

/** Whether a file was in this device's folder at the last sync, also one whose first send got no answer: gone now, it
 *  was deleted, or its folder was lost. */
export const wasHere = (f: State["files"][string]) => f.hash !== null || !!f.unsure?.some((sent) => sent !== null);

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
  /** Nothing was synced: every file of these folders is gone here, and he has not said why (D-new-emptied-folder). */
  emptied?: Emptied[];
  /** Files written or removed here: what the app shows must be read again. */
  changed: number;
}

export interface Device {
  keys: Keys;
  remote: Remote;
  files: Files;
  state: State;
  emptied?: Answer;
  /** Save a merge fingerprint before a replacement lands, its conflicting version before uploading, or a long push so far. */
  checkpoint?: () => Promise<void> | void;
  /** After each file a pull took: how many of how many. The state then already holds it (save it there, and a sync
   *  cut off after resumes from that file on). */
  progress?: (done: number, of: number) => Promise<void> | void;
}

/** Files held back in this pull must not be sent back as edits or deletes. `seen` are the files that were here as this
 *  sync began, or came in it; `late` that some of them have gone since. */
const held = new WeakMap<Result, { ids: Set<string>; seen: Set<string>; late?: boolean; problem?: string }>();
const heldBack = (result: Result) => held.get(result) ?? held.set(result, { ids: new Set(), seen: new Set() }).get(result)!;

/** What the server took is saved this long after, even while the next call stalls: an app closed part way would
 *  forget it, and the next sync would double a line he added or bring back a file he deleted. Not after every file,
 *  since a big library's state is megabytes. */
const SAVE_AFTER = 10_000;

/** Rounds of pull then push before giving up for now; each lost race means another device wrote in between. */
const ROUNDS = 5;

/** Brings this device and the server into step. `state` is changed in place: save it after, even on a throw. */
export async function sync(device: Device): Promise<Result> {
  const first = await pass(device);
  if (!held.get(first)?.late) return first;
  // Files went while it ran: from its start, a second pass can tell an emptied folder from a delete.
  const { conflicts, replaced } = first;
  if (conflicts.length || replaced) device.state.unsaid = { conflicts, ...(replaced && { replaced }) };
  const second = await pass({ ...device, emptied: undefined });
  second.changed += first.changed;
  if (held.get(second)?.late) second.pending = true;
  return second;
}

async function pass(device: Device): Promise<Result> {
  const result: Result = { conflicts: [], changed: 0 };
  // A file that synced and is no longer listed is sent as a delete. A folder that lost everything (a volume not
  // mounted, a restore cut off, a folder made again by `ore init`) would delete the library on every device, so it
  // stops here, before a pull can write into it and make it look alive. Every library has skills.yaml and nothing
  // in Ore removes it; `ore init` writes only top-level files, so a fresh folder holds none of the rest.
  let files = Object.values(device.state.files).filter(wasHere);
  const listed = new Set(await device.files.list());
  heldBack(result).seen = new Set(listed);
  const inFolders = files.filter((f) => f.path.includes("/") && f.lost !== "back" && f.lost !== "drop");
  const settings = files.find((f) => f.path === SETTINGS);
  if (settings || inFolders.length >= MANY || device.emptied) {
    if (settings && !listed.has(SETTINGS)) throw new Error(LIBRARY_GONE);
    // Whether a file is as it synced: undefined for one that can't be read now.
    const same = async (f: SyncedFile, path = f.path) => {
      const bytes = await device.files.read(path).catch((e) => {
        if (e instanceof Away) return undefined;
        throw e;
      });
      return bytes === undefined ? undefined : !!bytes && (await hashOf(bytes)) === f.hash;
    };
    const all = inFolders.length >= MANY && !inFolders.some((f) => listed.has(f.path));
    let gone = await emptied(files, listed, same, all);
    if (gone.length && !device.emptied) {
      // Deleted on another device, and here by a sync cut off before it was saved: no loss. Offline, he is asked.
      const { entries } = await device.remote.changes(device.state.seq).catch(() => ({ entries: [] as Entry[] }));
      const deleted = new Set(entries.filter((e) => !e.blob).map((e) => device.state.files[e.id]));
      files = files.filter((f) => !deleted.has(f) || listed.has(f.path));
      // The rest is asked about, however few they are now.
      gone = await emptied(files, listed, same, true);
    }
    if (all && !gone.length && files.some((f) => f.path.includes("/") && !f.lost)) throw new Error(LIBRARY_GONE);
    // What he is asked, and then his answer, is kept on every file it is about, and saved before anything is sent or
    // fetched: a sync cut off half way then finishes what he chose. He answered for the folders he was shown: another
    // found empty since asks again, with them.
    const answer = device.emptied, ask = !gone.every((g) => answer?.folders.includes(g.folder));
    const paused = files.some((f) => f.lost === "asked");
    const logGone = inFolders.some((f) => isLog(f.path) && !listed.has(f.path));
    const fetch = (f: State["files"][string]) => {
      delete f.unsure;
      delete f.own;
      if (f.hash !== null) f.lost = "back";
      else delete f.lost;
    };
    const own = (f: SyncedFile) => FOLDERS.some((folder) => inside(folder)(f.path));
    const before = FOLDERS.filter((folder) => files.some((f) => f.lost === "asked" && !f.own && inside(folder)(f.path)));
    const found = ask ? gone.some((g) => !before.includes(g.folder)) : !paused && !!answer && gone.length > 0;
    const meant = !ask && !!answer && !answer.back;
    // Whether the loss may have reached past the main folders: something else is missing too, or no main folder still
    // holds a file as it synced. If not, a feed list or a chat that differs is his own edit.
    const rest = (f: SyncedFile) => f !== settings && !isLog(f.path) && !own(f);
    let wide = found && files.some((f) => rest(f) && !inside("inbox")(f.path) && !listed.has(f.path));
    if (found && !wide) {
      wide = true;
      for (const f of files) if (wide && own(f) && listed.has(f.path) && !f.path.endsWith("/.skill")) wide = (await same(f)) !== true;
    }
    for (const f of files) {
      const here = listed.has(f.path);
      if (here && f.lost === "drop") delete f.lost;
      // Until he has answered, what goes that he isn't asked about (feeds, chats) comes back whatever he answers. So
      // does one made again since, by a feed he followed or a rating. Ore itself removes what it has imported from the inbox.
      if (isLog(f.path) ? found || logGone
        : rest(f) && (here ? wide && (await same(f)) === false : found || (paused && !inside("inbox")(f.path)))) fetch(f);
      const about = f.lost === "asked" || gone.some((g) => inside(g.folder)(f.path))
        // Put back is for whatever is missing there, also a loss too small to ask about. Delete also stops a Put back.
        || (!here && !!answer && (answer.back || f.lost === "back") && answer.folders.some((folder) => inside(folder)(f.path)));
      if (!about || (here && f.lost === "back")) continue;
      // Back since he was asked, as it synced: what he writes in it from then on is an ordinary edit.
      if (here && f.lost !== "asked" && before.some((folder) => inside(folder)(f.path))) continue;
      // Here again by his hand, or made since: another than synced is looked at with the server's beside it. One seen
      // back as it synced keeps its mark, with `own`, until the pause ends: gone again meanwhile, it is asked about.
      if (here && (f.own || (await same(f)) !== false)) {
        if (ask && f.lost === "asked") f.own = true;
        else delete f.lost, delete f.own;
      } else if (ask) (f.lost = "asked"), delete f.own;
      else if (!here && meant) f.lost = "drop";
      else {
        fetch(f);
        // Every one is here again and he said nothing: he put the folder back himself. Or he deletes the rest: this stays.
        if (here && (!answer || meant)) f.own = true;
      }
    }
    // Settings changed beside the loss may be a fresh library's: weighed against the synced ones (`fresh`). Not when he
    // deletes everywhere: he meant the loss, and the settings here are his.
    if (settings && meant) delete settings.lost;
    else if (settings && (found || paused)) {
      // As they synced when the loss was found, or beside folders that still stand, they are no fresh library's.
      const differ = (await same(settings)) === false;
      const own = found ? !wide || !differ : settings.own;
      if (differ) fetch(settings);
      if (own) settings.own = true;
      else delete settings.own;
    }
    if (ask) return { ...result, emptied: gone };
    if (paused || answer || logGone) await device.checkpoint?.();
  }
  let timer: ReturnType<typeof setTimeout> | undefined, over = false;
  const saveSoon = () => {
    if (!over) timer ??= setTimeout(async () => {
      timer = undefined;
      try {
        await device.checkpoint?.();
      } catch {
        // Tried again; the save at the end of the sync says why.
        saveSoon();
      }
    }, SAVE_AFTER);
  };
  try {
    Object.assign(result, (device.state.unsaid ??= { conflicts: [] }));
    for (let round = 0; round < ROUNDS; round++) {
      await pull(device, result, saveSoon);
      // The next upload can replace the server's only current pointer to the other note. Keep it locally
      // before that PUT: after a lost reply, a fresh pull would see only our own edit (F1640).
      if (result.conflicts.some(notePath)) await device.checkpoint?.();
      const again = await push(device, result, saveSoon);
      if (!again) break;
      if (round === ROUNDS - 1) result.pending = true;
    }
    delete device.state.unsaid;
  } finally {
    if (device.state.unsaid && !device.state.unsaid.conflicts.length && !device.state.unsaid.replaced) delete device.state.unsaid;
    over = true;
    clearTimeout(timer);
  }
  // Show one actionable path at a time, alongside any server refusal.
  const problem = held.get(result)?.problem;
  if (problem) result.refused = result.refused ? `${problem} ${result.refused}` : problem;
  if (!result.pending) delete result.pending;
  if (!result.pending && !result.refused) device.state.lastComplete = Date.now();
  return result;
}

async function pull(d: Device, result: Result, saveSoon: () => void): Promise<void> {
  // What is to come back may be anywhere in the log.
  const back = Object.values(d.state.files).some((f) => f.lost === "back");
  const { entries: all, seq, log } = await d.remote.changes(back ? 0 : d.state.seq);
  // The server's log started again (it was emptied): take its whole log with no versions in common. A file another
  // device already sent again stands, this device's copy of it is set aside if it differs, and the rest is sent.
  // A state from before logs had ids, or a log behind this device's, counts as one that started again too.
  if ((log && log !== d.state.log && (d.state.log || d.state.seq > 0)) || seq < d.state.seq) {
    d.state.seq = 0;
    d.state.files = {};
    delete d.state.notes;
    delete d.state.lastComplete;
    d.state.log = log;
    return pull(d, result, saveSoon);
  }
  d.state.log = log;
  // An entry not taken (its file changed here meanwhile, or is away) comes again next sync: the log is read again
  // from just before it, and what was taken after it is skipped then by its version.
  let upTo = seq;
  const entries = all.filter((e) => e.seq > d.state.seq || d.state.files[e.id]?.lost === "back");
  for (const [i, entry] of entries.entries()) {
    if (!(await take(d, entry, result))) upTo = Math.min(upTo, entry.seq - 1);
    else if (upTo === seq) d.state.seq = Math.max(d.state.seq, entry.seq);
    // A file put back and changed again reads as made since the loss for as long as its mark is saved.
    saveSoon();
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

/** The version of a file this device sent without hearing back, if the server took it and keeps it still. Undefined when
 *  the server can't say now. */
async function answered(d: Device, id: string, version: number, unsure: (string | null)[]): Promise<SyncedFile | null | undefined> {
  try {
    const old = (await d.remote.versions?.())?.find((v) => v.id === id && v.version === version);
    const sealed = old && (await d.remote.blob(old.blob));
    if (!sealed || !unsure.includes(await hashOf(sealed))) return null;
    const { path, bytes } = await open(d.keys, id, sealed);
    return { path, version, blob: old.blob, hash: await hashOf(bytes) };
  } catch (e) {
    if (e instanceof SyncError && e.status === 404) return null;
    if (e instanceof SyncError && e.status >= 500) return undefined;
    throw e;
  }
}

const linesOf = (bytes: Uint8Array) => new Set(new TextDecoder().decode(bytes).split("\n").filter((line) => line.trim()));
/** Settings that lack most of the skills `common` had (or, when it had none, any line of it): a fresh library's, perhaps with a skill or two in it already.
 *  Settings that outlived the loss (`own`) are one only without any of them. */
const fresh = (common: Uint8Array, local: Uint8Array, own?: boolean) => {
  const ids = (settings: Uint8Array) => [...linesOf(settings)].flatMap((line) => /^[\s-]*id:\s*(.+?)\s*$/.exec(line)?.[1] ?? []);
  const [his, here] = [ids(common), new Set(ids(local))];
  const kept = his.filter((id) => here.has(id)).length;
  if (own) return his.length > 0 && !kept;
  return his.length ? kept * 2 < his.length : adds(local, common);
};
/** Whether a file has words `common` lacks. */
const adds = (common: Uint8Array, local: Uint8Array) => {
  const was = linesOf(common);
  return [...linesOf(local)].some((line) => !was.has(line));
};
/** Whether a file is an edit of `common`, by the lines it kept: three in four, or all but one. A source's, an exercise's or a note's that only lacks lines is as likely an older copy, from a backup:
 *  the server's stands. */
const editOf = (path: string, common: Uint8Array, local: Uint8Array) => {
  const [was, is] = [linesOf(common), linesOf(local)];
  const kept = [...was].filter((line) => is.has(line)).length;
  return (is.size > kept || !FOLDERS.some((folder) => inside(folder)(path))) && (kept * 4 >= was.size * 3 || (kept > 0 && kept === was.size - 1));
};

async function takeFile(d: Device, entry: Entry, result: Result): Promise<boolean> {
  let was = d.state.files[entry.id];
  if (was && was.version >= entry.version && was.lost !== "back") return true;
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
    // Put back, it is the version he had: no earlier one.
    if (was?.blob !== file.blob) remember(d.state, entry.id, was);
    was = d.state.files[entry.id] = file;
  };
  // This device's own change, whose answer was lost: known now, and no news to this file. Taken as another device's,
  // it was done here again over what he did since (a deleted file he had put back went from every device).
  // Each sealed file differs, even of the same words. Deletes are all alike: another device's, made before this one was
  // answered, brings the file back once rather than lose one he put back.
  if (was?.unsure && entry.version === was.version + 1 && was.unsure.includes(sealed ? await hashOf(sealed) : null)) return (accept(next), true);
  // Another device has built on it since: what changed here is weighed against that version, not the one before.
  if (was?.unsure && entry.version > was.version + 1) {
    const mine = await answered(d, entry.id, was.version + 1, was.unsure);
    if (mine === undefined) {
      result.pending = true;
      heldBack(result).ids.add(entry.id);
      return false;
    }
    if (mine) accept({ ...mine, ...(was.lost && { lost: was.lost }) });
  }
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
  // A crash can leave the merged file on disk with the old cursor. Verify the whole
  // replacement, allowing later appends here. If the server also moved on, merge
  // from the version already incorporated, not from the older common ancestor.
  const pending = was?.replacing;
  if (pending && local && local.length >= pending.size && (await hashOf(local.subarray(0, pending.size))) === pending.hash) {
    accept(pending.next, pending.conflict);
    if (pending.next.version === entry.version) return true;
  }
  // He chose to delete it everywhere: also as another device has changed it since. Not when that delete went through
  // unsaved (its answer lost, or the app shut down), and someone brought the file back after it: the version after the one he deleted is then no edit.
  if (was?.lost === "drop" && !local && theirs) {
    const old = entry.version > was.version + 1 && (await d.remote.versions?.().catch((e) => {
      if (e instanceof SyncError && e.status === 404) return undefined; // a server from before it listed them
      if (e instanceof SyncError && e.status >= 500) return null;
      throw e;
    }));
    if (old === null) {
      result.pending = true;
      heldBack(result).ids.add(entry.id);
      return false;
    }
    if (old === false || old?.some((v) => v.id === entry.id && v.version === was!.version + 1)) return ((d.state.files[entry.id] = { ...next, lost: "drop" }), true);
  }
  // The words this device last synced, sent again (below, or by another device): no news to what changed here since.
  // Gone from here, his delete stands against the very next version. After more, the file was perhaps deleted and put
  // back there, and it comes back as after any edit.
  if (was && (local || entry.version === was.version + 1) && was.hash !== null && was.hash === sent && was.lost !== "back") return (accept(next), true);
  const localHash = local ? await hashOf(local) : null;
  if (localHash !== theirHash && localHash !== (was?.hash ?? null) && !(was?.lost === "back" && !local)) {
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
    const common = prior ? (await open(d.keys, entry.id, prior)).bytes : null;
    // Waiting to come back, a file here is his own, put back by hand, or another by the same name: a fresh library's
    // settings, a log made again by one rating. A log (highlights too) keeps every line: one may be an older copy.
    const log = appendOnly(path) || (was?.lost === "back" && path.endsWith(".jsonl"));
    const base = common && local && was?.lost === "back" && (log || (path === SETTINGS ? fresh(common, local, was.own) : !editOf(path, common, local))) ? null : common;
    // No version in common, on a device with no finished sync behind this history (it lost it, or is joining with
    // its own copy) or one away past the server's 30 days: nothing says this device's file is the later one, and
    // the server's is what every other device already agrees on. The server's stands whole and this device's is
    // set aside (F2163: a phone whose history was cleared sent its old files over newer ones everywhere). Two
    // devices in step that each made the same new file keep the rule below: the later sync's stands. So does a file with
    // words of its own in a folder he put back himself, his edit or an older wording: he is told, and the other is a version.
    const stale = !base && !(was?.own && path !== SETTINGS && common && local && adds(common, local)) && !!local && !!bytes && !log && (!!was?.blob || !d.state.lastComplete);
    // His edit, or an older wording from a backup: lines the synced one had go only with a word to him.
    const drops = !!base && !log && was?.lost === "back" && adds(local ?? base, base);
    const merged = stale ? { bytes, conflict: false } : log && local && bytes ? { bytes: unionLog(local, bytes, base), conflict: false } : merge(path, base, local, bytes);
    if (drops) merged.conflict = true;
    // Only checkpoint additions. A shorter result could already be a prefix of
    // the old file, so matching it would not prove the replacement landed.
    // Set aside first: a crash after it only sets the same copy aside again.
    if (stale) {
      await d.files.keep(path, local);
      const { length } = (result.replaced ??= (d.state.unsaid ??= { conflicts: [] }).replaced ??= []);
      if (!result.replaced.includes(path)) result.replaced.push(path);
      // Saved for the first alone, since there may be hundreds: shut down here, the next sync still says it.
      if (!length) await d.checkpoint?.();
    }
    if (!stale && was && local && merged.bytes && merged.bytes.length > local.length) {
      was.replacing = { next, size: merged.bytes.length, hash: await hashOf(merged.bytes), conflict: merged.conflict };
      await d.checkpoint?.();
    }
    if (!(await put(d, path, merged.bytes, local, result))) {
      if (was) delete was.replacing;
      if (stale) result.replaced!.splice(result.replaced!.indexOf(path), 1);
      return false;
    }
    accept(next, merged.conflict);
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
  if (bytes) heldBack(result).seen.add(path);
  result.changed++;
  return true;
}

/** Sends every file that changed here since it last synced, deletes first, so one the server refuses for room
 *  never holds back the rest. False when all went (or were refused); true when another device won a race and its
 *  version was merged here, to send again. */
async function push(d: Device, result: Result, saveSoon: () => void): Promise<boolean> {
  const here = new Map<string, string>();
  for (const path of (await d.files.list()).filter(synced)) here.set(await fileId(d.keys, path), path);
  const missing = Object.entries(d.state.files).filter(([id, f]) => wasHere(f) && !here.has(id));
  const gone = missing.filter(([, f]) => !heldBack(result).seen.has(f.path) || f.lost === "drop").map(([id]) => id);
  heldBack(result).late = gone.length < missing.length;
  let again = false;
  // The more often a send failed, the later it goes: failing again (a big file on a slow line), it holds back nothing else.
  const late = (id: string) => d.state.files[id]?.unsure?.length ?? 0;
  for (const id of [...gone, ...[...here.keys()].sort((a, b) => late(a) - late(b))]) {
    if (heldBack(result).ids.has(id) || d.state.files[id]?.lost === "back") continue;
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
      const healed = await put(d, path!, clean, bytes, result).catch((e) => {
        if (!(e instanceof BlockedPath)) throw e;
        heldBack(result).problem ??= e.message;
        result.pending = true;
        return false;
      });
      if (!healed) continue;
      bytes = clean;
    }
    const hash = bytes ? await hashOf(bytes) : null;
    const was = d.state.files[id];
    // Unanswered, it is sent again even when he took it back: the server may yet take the first, and then refuses it as
    // older than this one.
    if ((was?.hash ?? null) === hash && !was?.unsure) continue;
    const sealed = bytes && path ? await seal(d.keys, id, path, bytes) : null;
    if (sealed && sealed.byteLength > MAX_FILE) {
      result.refused = TOO_BIG;
      continue;
    }
    const res = await d.remote.put(id, was?.version ?? 0, sealed, sealed?.byteLength ?? 0).catch(async (e) => {
      // Refused outright (signed out, say), it was not taken. A 200 cut off half way was.
      if (!(e instanceof SyncError && e.status >= 400 && e.status < 500)) d.state.files[id] = { ...(was ?? { version: 0, blob: null, hash: null }), path: path ?? was!.path, unsure: [...(was?.unsure ?? []), sealed && (await hashOf(sealed))] };
      throw e;
    });
    if (res.ok) {
      remember(d.state, id, was);
      d.state.files[id] = { path: path ?? was!.path, version: res.entry.version, blob: res.entry.blob, hash };
      // Its own write, next in the log: nothing lies between, so the next pull needn't fetch it back, and the live
      // line's news of it is no news here (live.ts).
      if (res.entry.seq === d.state.seq + 1) d.state.seq = res.entry.seq;
      saveSoon();
    } else if ("current" in res) {
      await take(d, res.current, result);
      again = true;
    } else {
      result.refused = res.refused;
      if (res.wait) return false;
    }
  }
  return again;
}
