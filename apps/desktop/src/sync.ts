// Ore Sync on the Mac (docs/design/ore-sync.md): while the app is open and Ore Sync is on, `ore sync` runs a minute
// apart, when he leaves the window (what he wrote goes before he picks up the iPhone) and when he comes back. What it
// wrote here is read again by the screens; a note changed on both devices, or a change past the free 1 GB, is said.
import { ore, type SyncResult, type SyncStatus } from "./ore";

const EVERY = 60_000;

/** Said once per thing, not on every sync: the same refusal a minute later is still the same news. */
const told = new Set<string>();

export function keepInSync(changed: () => void, say: (text: string, kind: "info" | "error") => void): () => void {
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
      told.delete("failed");
      if (r.changed) changed();
      for (const p of r.conflicts) say(`Changed on both devices: kept this Mac’s, the other is a version. ${p.split("/").pop()}`, "info");
      if (r.refused && !told.has(r.refused)) (told.add(r.refused), say(r.refused, "error"));
    } catch (e) {
      // A Mac offline for a while isn't news each minute.
      if (!told.has("failed")) (told.add("failed"), say(`Ore Sync couldn’t sync: ${e instanceof Error ? e.message : String(e)}`, "error"));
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
