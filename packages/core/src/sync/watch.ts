import { realpathSync, watch } from "node:fs";
import { basename, isAbsolute, relative } from "node:path";
import { synced } from "./client.ts";

// The Mac's folder watch for Ore Sync (docs/design/ore-sync.md, "Keeping in step"): what the app, the `ore` CLI or an
// agent writes into the library (D6) is sent once the folder has been quiet a moment, not at the next minute's sync.
// The watch only asks; the sync itself runs where the others do (apps/desktop/src/sync.ts), one at a time.

/** Not a change of his: a write midway (`.name.tmp`, renamed into place after) or iCloud's stand-in for a file it
 *  took off the disk (`.name.icloud`), which is still his. */
const passing = (name: string) => /^\..*\.(tmp|icloud)$/.test(name);

/** Whether a change the system named (`name`, under `root`) is one to sync. A name is taken as relative to the
 *  library, or made so when the system gave it whole (`real` is the library's own path with links resolved, as
 *  FSEvents may give it), so `.index/` and `.git/`, which every `ore` command writes, never set off a sync. */
export function worthSyncing(root: string, name: string | null, real = root): boolean {
  // No name: the system lost track of which file (a burst too big to name), so ask anyway.
  if (!name) return true;
  let path = name.split("\\").join("/");
  if (isAbsolute(path)) {
    const inside = [root, real].map((r) => relative(r, path).split("\\").join("/"))
      .find((r) => r !== ".." && !r.startsWith("../") && !isAbsolute(r));
    if (inside === undefined) return false;
    path = inside;
  }
  return synced(path) && !passing(basename(path));
}

/** Calls `changed` once the library at `root` has had no change to a synced file for `quiet` ms. Returns the stop. */
export function watchLibrary(root: string, changed: () => void, quiet = 2000): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const real = realpathSync(root);
  const watcher = watch(root, { recursive: true }, (_kind, name) => {
    if (!worthSyncing(root, name === null ? null : String(name), real)) return;
    clearTimeout(timer);
    timer = setTimeout(changed, quiet);
  });
  return () => {
    clearTimeout(timer);
    watcher.close();
  };
}
