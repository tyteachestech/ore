// Ore Sync on the Mac (docs/design/ore-sync.md): while the app is open and Ore Sync is on, `ore sync` runs a minute
// apart, when he leaves the window (what he wrote goes before he picks up the iPhone), when he comes back, and once
// the library folder is quiet after a change (`ore sync watch`: the app's writes, the CLI's, an agent's). What it
// wrote here is read again by the screens; a note changed on both devices, or a change past the free 1 GB, is said.
import { listen } from "@tauri-apps/api/event";
import { cancelOre, ore, oreJob, type SyncResult, type SyncStatus } from "./ore";
import { syncTeller, type SyncSay } from "./sync-said";

const EVERY = 60_000;

export function keepInSync(changed: () => void, say: SyncSay): () => void {
  const tell = syncTeller("this Mac", say);
  let busy = false;
  // A change seen while a sync ran (one it may have missed): one more sync once it ends.
  let again = false;
  let stopped = false;
  let watching = false;
  let watches = 0;
  const unwatch = () => {
    if (watching) void cancelOre("sync-watch");
    watching = false;
  };
  const watch = () => {
    if (watching || stopped) return;
    watching = true;
    const mine = ++watches;
    // Runs until the app quits; one that ended (Ore Sync turned off, an error) starts again with the next sync.
    oreJob("sync-watch", null, "sync", "watch")
      .catch(() => {})
      .finally(() => mine === watches && (watching = false));
  };
  const run = async () => {
    if (stopped) return;
    if (busy) return void (again = true);
    busy = true;
    again = false;
    try {
      // No answer about whether it's on (an older `ore`, the browser's stand-in library) is off.
      const status = await ore<SyncStatus>("sync", "status").catch(() => null);
      if (!status?.on || !status.signedIn) {
        unwatch();
        return;
      }
      watch();
      const r = await ore<SyncResult>("sync");
      if (r.changed) changed();
      tell(r);
    } catch (e) {
      tell(e instanceof Error ? e : new Error(String(e)));
    } finally {
      busy = false;
      if (again) void run();
    }
  };
  const first = setTimeout(run, 3000);
  const timer = setInterval(run, EVERY);
  const heard = listen("ore-sync-watch", () => void run()).catch(() => () => {});
  addEventListener("blur", run);
  addEventListener("focus", run);
  return () => {
    stopped = true;
    clearTimeout(first);
    clearInterval(timer);
    void heard.then((off) => off());
    unwatch();
    removeEventListener("blur", run);
    removeEventListener("focus", run);
  };
}

/** Settings › Ore Sync on the Mac: on, off, and the recovery code to give the iPhone. */
export const syncSettings = {
  status: () => ore<SyncStatus>("sync", "status"),
  turnOn: () => ore<{ code: string }>("sync", "on").then((r) => r.code),
  turnOff: () => ore<{ on: false }>("sync", "off").then(() => {}),
};
