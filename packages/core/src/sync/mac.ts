import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { writeAtomic } from "../fsutil.ts";
import type { Library } from "../library.ts";
import { emptyState, sync, type Result, type State } from "./client.ts";
import { fromRecoveryCode, keysFrom, newLibraryKey, recoveryCode } from "./crypto.ts";
import { folderFiles } from "./folder.ts";
import { httpRemote } from "./http.ts";

// Ore Sync on the Mac (docs/design/ore-sync.md): the library key, this Mac's sync state and the Ore Cloud session,
// all beside the app's own data, outside the library (which may still sit in iCloud Drive), in files only he can
// read. Not the Keychain: each auto-update re-signs the app, and the Keychain would ask for his password every time
// (the same reason the session is a file, D404).

const home = () => process.env.ORE_SYNC_HOME ?? join(homedir(), "Library/Application Support/com.tylerpoelking.ore");
const KEY = "sync-key";
/** The key while Ore Sync is off: kept, since the synced library and the iPhone's code still need it. */
const KEY_OFF = "sync-key-off";
const STATE = "sync-state.json";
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

export const syncStatus = (): SyncStatus => ({ on: !!read(KEY), signedIn: !!read(SESSION) });

/** Turns Ore Sync on with a new library key, or keeps the one there is: the recovery code, to type (or paste) on
 *  the iPhone and to keep somewhere safe. */
export function turnOn(): string {
  const kept = read(KEY) || read(KEY_OFF);
  if (kept) {
    if (!read(KEY)) secret(KEY, kept);
    rmSync(join(home(), KEY_OFF), { force: true });
    return recoveryCode(fromRecoveryCode(kept));
  }
  const code = recoveryCode(newLibraryKey());
  secret(KEY, code);
  return code;
}

/** Joins a library another device turned on, from its recovery code. */
export function joinLibrary(code: string): string {
  const clean = recoveryCode(fromRecoveryCode(code));
  secret(KEY, clean);
  rmSync(join(home(), KEY_OFF), { force: true });
  rmSync(join(home(), STATE), { force: true });
  return clean;
}

/** Off: this Mac stops syncing; the library's files stay as they are. The key is kept aside, so turning it on again
 *  opens the same synced library with the same code (a new key couldn't open what is already there). */
export function turnOff() {
  const kept = read(KEY);
  if (kept) secret(KEY_OFF, kept);
  rmSync(join(home(), KEY), { force: true });
}

/** One sync of the library with Ore Sync. Throws when it's off or he isn't signed in, in words to show. */
export async function syncNow(lib: Library, go: typeof fetch = fetch): Promise<Result> {
  const code = read(KEY);
  if (!code) throw new Error("Ore Sync is off on this Mac.");
  const session = read(SESSION);
  if (!session) throw new Error("Sign in to Ore Cloud to sync (Settings › Ore Cloud).");
  // The state is of one library: another library (ORE_LIBRARY, a move) starts with none.
  const saved = existsSync(join(home(), STATE)) ? (JSON.parse(readFileSync(join(home(), STATE), "utf8")) as { library: string; state: State }) : null;
  const state = saved?.library === lib.root ? saved.state : emptyState();
  const save = () => writeAtomic(join(home(), STATE), JSON.stringify({ library: lib.root, state }));
  try {
    return await sync({ keys: await keysFrom(fromRecoveryCode(code)), remote: httpRemote(server(), session, go), files: folderFiles(lib), state });
  } finally {
    save();
  }
}
