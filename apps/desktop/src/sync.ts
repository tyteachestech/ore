// Ore Sync on the Mac (docs/design/ore-sync.md): while the app is open and Ore Sync is on, `ore sync` runs a minute
// apart, when he leaves the window (what he wrote goes before he picks up the iPhone), when he comes back, and once
// the library folder is quiet after a change (`ore sync watch`: the app's writes, the CLI's, an agent's). What it
// wrote here is read again by the screens; a note changed on both devices, or a change past the free 1 GB, is said.
import { listen } from "@tauri-apps/api/event";
import { cancelOre, ore, oreJob, type SyncCode, type SyncMove, type SyncResult, type SyncStatus } from "./ore";
import type { Answer } from "../../../packages/core/src/sync/client";
import { syncAttempt, syncTeller, type SyncSay } from "./sync-said";

const EVERY = 60_000;
/** The library's own refusals (core's sync/local.ts). */
const UNVERIFIED = /^Ore can’t (find the verified|verify this) local /;
/** How long a folder watch that failed at once waits before it is tried again. */
const WATCH_REST = 10 * 60_000;

/** Counted across loops: a loop started again (the app's effect run again) never names its watch as the one the
 *  old loop is stopping, whose end would take the new one's entry with it (main.rs drops a job by its name). */
let watches = 0;

export function keepInSync(changed: () => void, say: SyncSay): () => void {
  const report = syncTeller("this Mac", say);
  let busy = false;
  // A change seen while a sync ran (one it may have missed): one more sync once it ends.
  let again = false;
  let manualWaiting = false;
  /** What he said of folders found empty, for the next sync alone: whether it runs or not. */
  let emptied: Answer | undefined;
  let stopped = false;
  let watching = false;
  /** A watch that failed soon after it started (a folder it can't watch, an older `ore`) isn't started again until
   *  then: the minute's sync goes on meanwhile. */
  let restAt = 0;
  // Each watch has its own name, so the end of one being stopped never loses the next one's (ore_cancel).
  const job = () => `sync-watch-${watches}`;
  const unwatch = () => {
    if (watching) void cancelOre(job());
    watching = false;
  };
  const watch = () => {
    if (watching || stopped || Date.now() < restAt) return;
    watching = true;
    const mine = ++watches;
    const began = Date.now();
    // Runs until the app quits; one that ended (Ore Sync turned off, an error) starts again with the next sync.
    oreJob(job(), null, "sync", "watch")
      .catch(() => {
        if (mine === watches && watching && Date.now() - began < WATCH_REST) restAt = Date.now() + WATCH_REST;
      })
      .finally(() => mine === watches && (watching = false));
  };
  const run = async (heard = false, manual = false) => {
    if (stopped) return;
    if (busy) {
      again ||= heard;
      manualWaiting ||= manual;
      return;
    }
    manualWaiting = false;
    busy = true;
    const own = emptied;
    emptied = undefined;
    const tell = syncAttempt(report);
    again = false;
    try {
      // No answer about whether it's on (an older `ore`, the browser's stand-in library) is off. But a library that
      // can't be verified refuses only a sync that is on: taken for off, it hid eight days without one.
      const status = await ore<SyncStatus>("sync", "status").catch((e) => {
        if (UNVERIFIED.test(e instanceof Error ? e.message : String(e))) throw e;
        return null;
      });
      if (!status?.on || !status.signedIn) {
        unwatch();
        if (manual) tell(new Error("Check that Ore Sync is on and you’re signed in."));
        return;
      }
      watch();
      const r = await ore<SyncResult>("sync", ...(own ? [own.back ? "--put-back" : "--emptied", own.folders.join(",")] : []));
      if (r.changed) changed();
      tell(r);
    } catch (e) {
      tell(e instanceof Error ? e : new Error(String(e)));
    } finally {
      busy = false;
      if (manual && !stopped) window.dispatchEvent(new window.Event("ore:sync-checked"));
      if (again) void run(true, manualWaiting);
    }
  };
  const first = setTimeout(() => run(), 3000);
  const timer = setInterval(() => run(), EVERY);
  const heard = listen("ore-sync-watch", () => void run(true)).catch(() => () => {});
  const now = () => void run(true);
  const check = (e: Event) => {
    emptied = (e as CustomEvent<Answer | null>).detail ?? emptied;
    void run(true, true);
  };
  // FSEvents follows the directory it opened. Once ~/Ore points to another folder, reopen the watch too.
  const switched = () => {
    unwatch();
    restAt = 0;
    void run(true);
  };
  addEventListener("ore:sync-folder", switched);
  addEventListener("ore:sync-request", check);
  addEventListener("blur", now);
  addEventListener("focus", now);
  return () => {
    stopped = true;
    clearTimeout(first);
    clearInterval(timer);
    void heard.then((off) => off());
    unwatch();
    removeEventListener("ore:sync-folder", switched);
    removeEventListener("ore:sync-request", check);
    removeEventListener("blur", now);
    removeEventListener("focus", now);
  };
}

/** Settings › Ore Sync on the Mac: on, off, and the recovery code to give the iPhone. */
export const syncSettings = {
  status: () => ore<SyncStatus>("sync", "status"),
  useLocal: async () => {
    const copy = await ore<SyncMove>("sync", "local", "--confirm");
    // Status verifies the live link and its directory identity against the
    // receipt. A stale answer must never send Turn on to a different folder.
    const status = await ore<SyncStatus>("sync", "status");
    if (status.folder !== "local") throw new Error("Ore couldn’t find the verified local library. Check your library folder and try again.");
    return copy;
  },
  turnOn: () => ore<SyncCode>("sync", "on").then((r) => r.code),
  showCode: () => ore<SyncCode>("sync", "code").then((r) => r.code),
  turnOff: () => ore("sync", "off").then(() => {}),
};
