// Ore Sync on the Mac (docs/design/ore-sync.md): while the app is open and Ore Sync is on, `ore sync` runs a minute
// apart, when he leaves the window (what he wrote goes before he picks up the iPhone) and when he comes back. What it
// wrote here is read again by the screens; a note changed on both devices, or a change past the free 1 GB, is said.
import { ore, type SyncResult, type SyncStatus } from "./ore";
import { syncTeller, type SyncSay } from "./sync-said";

const EVERY = 60_000;

export function keepInSync(changed: () => void, say: SyncSay): () => void {
  const tell = syncTeller("this Mac", say);
  let busy = false;
  let stopped = false;
  const run = async () => {
    if (busy || stopped) return;
    busy = true;
    try {
      // No answer about whether it's on (an older `ore`, the browser's stand-in library) is off.
      const status = await ore<SyncStatus>("sync", "status").catch(() => null);
      if (!status?.on || !status.signedIn) return;
      const r = await ore<SyncResult>("sync");
      if (r.changed) changed();
      tell(r);
    } catch (e) {
      tell(e instanceof Error ? e : new Error(String(e)));
    } finally {
      busy = false;
    }
  };
  const first = setTimeout(run, 3000);
  const timer = setInterval(run, EVERY);
  addEventListener("blur", run);
  addEventListener("focus", run);
  return () => {
    stopped = true;
    clearTimeout(first);
    clearInterval(timer);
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
