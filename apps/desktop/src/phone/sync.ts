// Ore Sync on the iPhone (docs/design/ore-sync.md). With it on, the library lives in the app's own folder (lib.rs
// `sync_dir`), not iCloud Drive, and syncs with Ore Cloud: when the app opens and comes back, a minute apart while it is
// on screen, and as it leaves (iOS gives a few seconds). The library key is the Mac's recovery code, kept in the
// Keychain; the session stays in the shell (`sync_call`), never in the page.
import { invoke } from "@tauri-apps/api/core";
import { emptyState, sync, type Result, type State } from "../../../../packages/core/src/sync/client";
import { fromRecoveryCode, keysFrom, recoveryCode } from "../../../../packages/core/src/sync/crypto";
import { httpRemote } from "../../../../packages/core/src/sync/http";
import { syncTeller } from "../sync-said";
import { flush, syncFiles } from "./fs";

/** Where this phone's sync state is kept: the page's own storage, since the library's `.ore/` is rebuilt each launch. */
const STATE = "ore.sync-state";

export const syncKey = () => invoke<string | null>("sync_key").catch(() => null);

/** Ore Sync on with the Mac's recovery code: kept in the Keychain. Throws in words when it isn't one. The app
 *  then starts again on the synced folder. */
export async function joinSync(code: string) {
  const clean = recoveryCode(fromRecoveryCode(code));
  if (!(await invoke<boolean>("sync_set_key", { code: clean }))) throw new Error("Couldn’t keep the code on this iPhone. Try again.");
  localStorage.removeItem(STATE);
}

/** Off: this iPhone forgets the key and goes back to the iCloud Drive folder, which the Mac kept up to date. */
export async function leaveSync() {
  await invoke<boolean>("sync_set_key", { code: "" });
  localStorage.removeItem(STATE);
}

/** The shell's call to Ore Sync as `fetch`, for core's client: status in two bytes, then the body. */
const viaShell = (async (url: string | URL | Request, init?: RequestInit) => {
  const u = new URL(String(url));
  const body = init?.body instanceof Uint8Array ? init.body : new Uint8Array();
  const out = new Uint8Array(await invoke<ArrayBuffer>("sync_call", body, { headers: { "x-method": init?.method ?? "GET", "x-path": encodeURIComponent(u.pathname + u.search) } }));
  return new Response(out.slice(2), { status: (out[0]! << 8) | out[1]!, headers: { "content-type": "application/json" } });
}) as typeof fetch;

let running: Promise<Result | null> | null = null;

/** What a sync says, on the screen PhoneApp shows: an `ore:sync-said` event with `{ text, kind }`. */
const tell = syncTeller("this iPhone", (text, kind) => dispatchEvent(new CustomEvent("ore:sync-said", { detail: { text, kind } })));

/** One sync, when Ore Sync is on (null when it's off). Each file's read and write runs in `turn`, between commands,
 *  never during one; the network waits in between hold nothing up. A failure is said (once), and answers null. */
export function syncNow(prefix: string, turn: <T>(f: () => Promise<T>) => Promise<T>): Promise<Result | null> {
  running ??= (async () => {
    const code = await syncKey();
    if (!code) return null;
    const keys = await keysFrom(fromRecoveryCode(code));
    const saved = localStorage.getItem(STATE);
    const state: State = saved ? (JSON.parse(saved) as State) : emptyState();
    try {
      const r = await sync({ keys, remote: httpRemote("https://sync", "", viaShell), files: syncFiles(prefix, turn), state });
      tell(r);
      return r;
    } catch (e) {
      tell(e instanceof Error ? e : new Error(String(e)));
      return null;
    } finally {
      localStorage.setItem(STATE, JSON.stringify(state));
      // What it brought lands in the folder before iOS can suspend the app.
      await flush();
    }
  })().finally(() => (running = null));
  return running;
}
