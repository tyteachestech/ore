import { watch } from "node:fs";
import { basename } from "node:path";
import { synced } from "./client.ts";

// The Mac's folder watch for Ore Sync (docs/design/ore-sync.md, "Keeping in step"): what the app, the `ore` CLI or an
// agent writes into the library (D6) is sent once the folder has been quiet a moment, not at the next minute's sync.
// The watch only asks; the sync itself runs where the others do (apps/desktop/src/sync.ts), one at a time.

/** Not a change of his: a write midway (`.name.tmp`, renamed into place after) or iCloud's stand-in for a file it
 *  took off the disk (`.name.icloud`), which is still his. */
const passing = (name: string) => /^\..*\.(tmp|icloud)$/.test(name);

/** Calls `changed` once the library at `root` has had no change to a synced file for `quiet` ms. Returns the stop. */
export function watchLibrary(root: string, changed: () => void, quiet = 2000): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const watcher = watch(root, { recursive: true }, (_kind, name) => {
    // No name: the system lost track of which file (a burst too big to name), so ask anyway.
    const path = name ? String(name).split("\\").join("/") : null;
    if (path && (!synced(path) || passing(basename(path)))) return;
    clearTimeout(timer);
    timer = setTimeout(changed, quiet);
  });
  return () => {
    clearTimeout(timer);
    watcher.close();
  };
}
