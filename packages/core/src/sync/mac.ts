import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { writeAtomic } from "../fsutil.ts";
import { libraryRoot, type Library } from "../library.ts";
import { resolve } from "node:path";
import { UNREADABLE_HISTORY, emptyState, recoverNote, sync, type Result, type State } from "./client.ts";
import { fromRecoveryCode, keysFrom, newLibraryKey, recoveryCode } from "./crypto.ts";
import { folderFiles } from "./folder.ts";
import { httpRemote } from "./http.ts";
import { listenLive, type Had } from "./live.ts";

// Ore Sync on the Mac (docs/design/ore-sync.md): the library key, this Mac's sync state and the Ore Cloud session,
// all beside the app's own data, outside the library (which may still sit in iCloud Drive), in files only he can
// read. Not the Keychain: each auto-update re-signs the app, and the Keychain would ask for his password every time
// (the same reason the session is a file, D404).

const home = () => process.env.ORE_SYNC_HOME ?? join(homedir(), "Library/Application Support/com.tylerpoelking.ore");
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
}

/** The library this key syncs: as turned on, or for a key from before that was kept, the default one (~/Ore). */
const bound = () => read(LIBRARY) || resolve(join(homedir(), "Ore"));
const mine = (root: string) => resolve(root) === bound();
function checkLibrary(root: string) {
  if (!mine(root)) throw new Error(`Ore Sync is only for the library at ${bound()}, not ${resolve(root)}.`);
}

/** A stale Show button must never make a key or turn sync back on. */
export function showCode(root = libraryRoot()): string {
  const code = read(KEY);
  if (!code) throw new Error("Ore Sync is off on this Mac.");
  checkLibrary(root);
  return recoveryCode(fromRecoveryCode(code));
}

/** On only for the library it was turned on for (`root`, the library `ore` is pointed at). */
export const syncStatus = (root = libraryRoot()): SyncStatus => ({ on: !!read(KEY) && mine(root), signedIn: !!read(SESSION) });

/** Turns Ore Sync on with a new library key, or keeps the one there is: the recovery code, to type (or paste) on
 *  the iPhone and to keep somewhere safe. */
export function turnOn(root = libraryRoot()): string {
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
export function joinLibrary(code: string, root = libraryRoot()): string {
  if (read(KEY) || read(KEY_OFF)) checkLibrary(root);
  const clean = recoveryCode(fromRecoveryCode(code));
  secret(LIBRARY, resolve(root));
  secret(KEY, clean);
  rmSync(join(home(), KEY_OFF), { force: true });
  rmSync(join(home(), STATE), { force: true });
  return clean;
}

/** Off: this Mac stops syncing; the library's files stay as they are. The key is kept aside, so turning it on again
 *  opens the same synced library with the same code (a new key couldn't open what is already there). */
export function turnOff(root = libraryRoot()) {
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

/** One sync of the library with Ore Sync. Throws when it's off or he isn't signed in, in words to show. */
function context(lib: Library) {
  const code = showCode(lib.root);
  const session = read(SESSION);
  if (!session) throw new Error("Sign in to Ore Cloud to sync (Settings › Ore Cloud).");
  // The state is of one library: another library (ORE_LIBRARY, a move) starts with none.
  let saved: { library: string; state: State } | undefined;
  try {
    if (existsSync(join(home(), STATE))) saved = JSON.parse(readFileSync(join(home(), STATE), "utf8"));
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error(UNREADABLE_HISTORY);
    throw e;
  }
  const state = saved?.library === lib.root ? saved.state : emptyState();
  return { code, session, state };
}

export async function syncNow(lib: Library, go: typeof fetch = fetch): Promise<Result> {
  const { code, session, state } = context(lib);
  const save = () => writeAtomic(join(home(), STATE), JSON.stringify({ library: lib.root, state }));
  try {
    // A call that never reached the server (offline, DNS, a dropped line) throws the runtime's own words
    // ("getaddrinfo ENOTFOUND api.getore.app"): said as the iPhone's shell says it (F1389).
    const reach = ((...call: Parameters<typeof fetch>) =>
      go(...call).catch(() => {
        throw new Error("Can’t reach Ore Cloud. Check your connection.");
      })) as typeof fetch;
    return await sync({ keys: await keysFrom(fromRecoveryCode(code)), remote: httpRemote(server(), session, reach), files: folderFiles(lib), state, checkpoint: save });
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

/** Ore Sync's live line for this Mac (live.ts): `news` when another device has written past what this Mac has.
 *  Nothing when he isn't signed in. Returns the stop. */
export function listenForNews(root: string, news: () => void): () => void {
  return read(SESSION) ? listenLive(server(), () => read(SESSION), () => syncedTo(root), news) : () => {};
}
