import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { writeAtomic } from "../fsutil.ts";
import { libraryRoot, type Library } from "../library.ts";
import { Locked, withLock } from "../lock.ts";
import { UNREADABLE_HISTORY, checkedState, emptyState, recoverNote, sync, wasHere, type Answer, type Result, type State } from "./client.ts";
import { fromRecoveryCode, keysFrom, newLibraryKey, recoveryCode } from "./crypto.ts";
import { folderFiles } from "./folder.ts";
import { httpRemote } from "./http.ts";
import { listenLive, type Had } from "./live.ts";
import { restorable, restore } from "./restore.ts";
import { copyLocal, linkedFolder, settle } from "./local.ts";

// Ore Sync on the Mac (docs/design/ore-sync.md): the library key, this Mac's sync state and the Ore Cloud session,
// all beside the app's own data, outside the library (which may still sit in iCloud Drive), in files only he can
// read. Not the Keychain: each auto-update re-signs the app, and the Keychain would ask for his password every time
// (the same reason the session is a file, D404).

const home = () => process.env.ORE_SYNC_HOME ?? join(homedir(), "Library/Application Support/com.tylerpoelking.ore");
const receipt = () => join(home(), "sync-local.json");
const KEY = "sync-key";
/** The key while Ore Sync is off: kept, since the synced library and the iPhone's code still need it. */
const KEY_OFF = "sync-key-off";
const STATE = "sync-state.json";
/** The library Ore Sync was turned on for. Only that one syncs: a test or journey runs `ore` on a scratch library
 *  (ORE_LIBRARY) with this Mac's key and session, and synced its deletes into his real library (2026-12-07, 37 files). */
const LIBRARY = "sync-library";
/** Where the Mac's sign-in keeps its session (apps/desktop/src-tauri/src/cloud.rs). */
const SESSION = "cloud-session";
export const server = () => process.env.ORE_CLOUD_URL ?? "https://api.getore.app";

// A live transfer owns its cursor and folder until its final save, even across separate CLI processes.
// Do not hold the library write lock across a network call. Reading and reviewing can continue.
async function exclusive<T>(run: () => T | Promise<T>): Promise<T> {
  const path = join(home(), "sync.lock");
  try {
    return await withLock(path, run, 250);
  } catch (e) {
    if (e instanceof Locked && e.path === path) throw new Error("Ore Sync is busy. Wait for the current sync or copy to finish, then try again.");
    throw e;
  }
}

const read = (name: string) => {
  const p = join(home(), name);
  return existsSync(p) ? readFileSync(p, "utf8").trim() : "";
};
function secret(name: string, text: string) {
  mkdirSync(home(), { recursive: true });
  const p = join(home(), name);
  // Made new each time, so it is made only his to read whatever was there before.
  rmSync(p, { force: true });
  writeFileSync(p, text, { mode: 0o600 });
}

export interface SyncStatus {
  on: boolean;
  signedIn: boolean;
  folder?: "icloud" | "local";
}

/** The library this key syncs: as turned on, or for a key from before that was kept, the default one (~/Ore). */
const bound = () => read(LIBRARY) || resolve(join(homedir(), "Ore"));
const mine = (root: string) => resolve(root) === bound();
function checkLibrary(root: string) {
  if (!mine(root)) throw new Error(`Ore Sync is only for the library at ${bound()}, not ${resolve(root)}.`);
  linkedFolder(root, receipt());
}
function requireLocal(root: string) {
  const folder = linkedFolder(root, receipt());
  if (folder === "icloud") throw new Error("First copy and verify your iCloud library on this Mac. Choose Copy and switch in Settings or run ore sync local --confirm.");
  if (folder === "local") settle(root, receipt());
  // ORE_LIBRARY can also point straight at iCloud or through a second link.
  const path = existsSync(root) ? realpathSync(root) : resolve(root);
  if (path.startsWith(join(homedir(), "Library/Mobile Documents") + "/")) throw new Error("This library is in iCloud Drive. Use the ~/Ore link to copy and verify it before turning on Ore Sync.");
}

const knownFiles = (state: State) => Object.values(state.files).filter(wasHere).map((f) => f.path);

/** A stale Show button must never make a key or turn sync back on. */
export function showCode(root = libraryRoot()): string {
  const code = read(KEY);
  if (!code) throw new Error("Ore Sync is off on this Mac.");
  checkLibrary(root);
  return recoveryCode(fromRecoveryCode(code));
}

/** On only for the library it was turned on for (`root`, the library `ore` is pointed at). */
export function syncStatus(root = libraryRoot()): SyncStatus {
  const on = !!read(KEY) && mine(root);
  let folder: SyncStatus["folder"];
  // A library that can't be verified stops a sync that is on. With it off there is none: turning it on says it.
  try { folder = linkedFolder(root, receipt()); } catch (e) { if (on) throw e; }
  return { on, signedIn: !!read(SESSION), folder };
}

export function moveLocal(root = libraryRoot()) {
  return exclusive(() => {
    if (read(KEY) || read(KEY_OFF)) checkLibrary(root);
    return copyLocal(root, knownFiles(savedState(root)), receipt());
  });
}

/** Turns Ore Sync on with a new library key, or keeps the one there is: the recovery code, to type (or paste) on
 *  the iPhone and to keep somewhere safe. */
export const turnOn = (root = libraryRoot()) => exclusive(() => enable(root));
function enable(root: string): string {
  if (!read(KEY)) requireLocal(root);
  const kept = read(KEY) || read(KEY_OFF);
  if (kept) {
    checkLibrary(root);
    const code = recoveryCode(fromRecoveryCode(kept));
    if (!read(KEY)) secret(KEY, kept);
    rmSync(join(home(), KEY_OFF), { force: true });
    return code;
  }
  const code = recoveryCode(newLibraryKey());
  secret(LIBRARY, resolve(root));
  secret(KEY, code);
  return code;
}

/** Joins a library another device turned on, from its recovery code. */
export const joinLibrary = (code: string, root = libraryRoot()) => exclusive(() => connect(code, root));
function connect(code: string, root: string): string {
  const kept = read(KEY) || read(KEY_OFF);
  if (kept) checkLibrary(root);
  requireLocal(root);
  const clean = recoveryCode(fromRecoveryCode(code));
  // Joining this same library again is a resume. Losing the common version
  // would turn every unchanged local file into a competing offline edit.
  if (kept && recoveryCode(fromRecoveryCode(kept)) === clean) return enable(root);
  secret(LIBRARY, resolve(root));
  secret(KEY, clean);
  rmSync(join(home(), KEY_OFF), { force: true });
  rmSync(join(home(), STATE), { force: true });
  return clean;
}

/** Off: this Mac stops syncing; the library's files stay as they are. The key is kept aside, so turning it on again
 *  opens the same synced library with the same code (a new key couldn't open what is already there). */
export const turnOff = (root = libraryRoot()) => exclusive(() => disable(root));
function disable(root: string) {
  const kept = read(KEY);
  if (kept) {
    checkLibrary(root);
    secret(KEY_OFF, kept);
  }
  rmSync(join(home(), KEY), { force: true });
}

/** A history read must never save an old copy over an in-flight sync. */
export async function noteHistory(lib: Library, blob?: string) {
  const { code, session, state } = context(lib);
  if (!blob) return { notes: state.notes ?? [], lastComplete: state.lastComplete };
  return recoverNote({ keys: await keysFrom(fromRecoveryCode(code)), remote: httpRemote(server(), session), state }, blob);
}

/** What a restore can bring back: versions a sync replaced or deleted in the server's last 30 days, by path. */
export async function restoreList(lib: Library) {
  const { session, state } = context(lib);
  return restorable({ remote: httpRemote(server(), session), state });
}

/** Writes earlier versions back into the library: the one named, or with none the newest of every file that is
 *  gone. Holds sync's own lock, so no sync reads the folder half restored; the next sync sends them on. */
export const restoreNow = (lib: Library, blob?: string) => exclusive(async () => {
  const { code, session, state } = context(lib);
  const d = { keys: await keysFrom(fromRecoveryCode(code)), remote: httpRemote(server(), session), state, files: folderFiles({ root: realpathSync(lib.root) }, knownFiles(state)) };
  if (blob) return { restored: [await restore(d, blob)] };
  const newest = new Map<string, string>();
  // Only a file that isn't in the folder now: one already put back, or made again since, is never written over.
  for (const v of await restorable(d)) if (v.deleted && !newest.has(v.path) && !(await d.files.read(v.path))) newest.set(v.path, v.blob);
  const restored: string[] = [];
  for (const b of newest.values()) restored.push(await restore(d, b));
  return { restored: restored.sort() };
});

/** One sync of the library with Ore Sync. Throws when it's off or he isn't signed in, in words to show. */
function context(lib: Library) {
  const code = showCode(lib.root);
  const session = read(SESSION);
  if (!session) throw new Error("Sign in to Ore Cloud to sync (Settings › Ore Cloud).");
  return { code, session, state: savedState(lib.root) };
}

function savedState(root: string): State {
  // Only a genuinely new library starts with no history. Never reset a damaged cursor or carry it to a new path.
  const path = join(home(), STATE);
  if (!existsSync(path)) return emptyState();
  let saved: { library: string; state: State };
  try {
    saved = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error(UNREADABLE_HISTORY);
    throw e;
  }
  if (!saved || typeof saved.library !== "string") throw new Error(UNREADABLE_HISTORY);
  if (saved.library !== root) throw new Error("This sync history belongs to another library. Check your library folder before syncing.");
  return checkedState(saved.state);
}

export const syncNow = (lib: Library, go: typeof fetch = fetch, emptied?: Answer) => exclusive(() => transfer(lib, go, emptied));
async function transfer(lib: Library, go: typeof fetch, emptied?: Answer): Promise<Result> {
  const { code, session, state } = context(lib);
  // A stale process must never follow a replacement link into someone else's library (F1644).
  // Pin all file work to the physical folder and check our authority again at each round trip and checkpoint.
  const root = realpathSync(lib.root);
  if (linkedFolder(lib.root, receipt()) === "local") settle(lib.root, receipt());
  const current = () => {
    if (realpathSync(lib.root) !== root || showCode(lib.root) !== code || read(SESSION) !== session) {
      throw new Error("Your library or account changed during sync. Check the active library, then try again.");
    }
  };
  const save = () => {
    current();
    writeAtomic(join(home(), STATE), JSON.stringify({ library: lib.root, state }));
  };
  try {
    // A call that never reached the server (offline, DNS, a dropped line) throws the runtime's own words
    // ("getaddrinfo ENOTFOUND api.getore.app"): said as the iPhone's shell says it (F1389).
    const reach = (async (...call: Parameters<typeof fetch>) => {
      current();
      const response = await go(...call).catch(() => {
        throw new Error("Can’t reach Ore Cloud. Check your connection.");
      });
      current();
      return response;
    }) as typeof fetch;
    const files = folderFiles({ root }, knownFiles(state));
    return await sync({ keys: await keysFrom(fromRecoveryCode(code)), remote: httpRemote(server(), session, reach), files, state, emptied, checkpoint: save });
  } finally {
    save();
  }
}

/** Where this Mac's sync of the library at `root` has got to in Ore Sync's log (nowhere when it never has). */
export function syncedTo(root: string): Had {
  try {
    const saved = JSON.parse(readFileSync(join(home(), STATE), "utf8")) as { library: string; state: State };
    return saved.library === root ? { seq: saved.state.seq, log: saved.state.log } : { seq: 0 };
  } catch {
    return { seq: 0 };
  }
}

/** Asked before `ore init` makes a library at `root`. One that synced from there and is gone was moved, or its disk or
 *  iCloud folder isn't there yet: an empty one in its place passes for the same library, and the next sync deletes on
 *  every device what it doesn't hold (F2372). With Ore Sync off he may start again there; the history goes, so turning
 *  it on brings the synced files into the new library. Returns what puts it back when the library couldn't be made. */
export function beforeInit(root: string): (() => void) | undefined {
  const path = join(home(), STATE);
  if (existsSync(join(root, "skills.yaml")) || !existsSync(path)) return;
  const history = readFileSync(path, "utf8");
  try {
    const { library, state } = JSON.parse(history) as { library: string; state: State };
    // A first sync that stopped part way has files and no place in the log yet.
    if (library !== root || !(state.seq || Object.keys(state.files).length)) return;
  } catch {
    return; // unreadable: the next sync says so and stops
  }
  if (read(KEY)) throw new Error(`Your library isn’t at ${root}, and Ore Sync is on for it. If the folder was moved, put it back there. If it is on another disk, connect the disk. Then try again.`);
  rmSync(path);
  return () => writeAtomic(path, history);
}

/** Ore Sync's live line for this Mac (live.ts): `news` when another device has written past what this Mac has.
 *  Nothing when he isn't signed in. Returns the stop. */
export function listenForNews(root: string, news: () => void): () => void {
  return read(SESSION) ? listenLive(server(), () => read(SESSION), () => syncedTo(root), news) : () => {};
}
