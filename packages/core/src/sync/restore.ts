import { hashOf, open } from "./crypto.ts";
import { Changed, SyncError, plain, type Device, type Old } from "./client.ts";

// Bringing back what a sync deleted or replaced (docs/design/ore-sync.md, Restore). The server keeps every replaced
// or deleted version for 30 days; this device knows each file's path from its own sync history, so the list needs no
// download. A restore writes the old version into the library as an ordinary edit, and the next sync sends it on.

export interface Restorable extends Old {
  path: string;
  /** Deleted at the last sync. A local draft may have since appeared at this path. */
  deleted: boolean;
}

export const NO_LIST = "Ore Cloud can’t list earlier versions yet. Try again after it is updated.";

/** Every earlier version this device can name, newest replaced first. A file this device never synced has no path
 *  here and is left out. */
export async function restorable(d: Pick<Device, "state" | "remote">): Promise<Restorable[]> {
  if (!d.remote.versions) throw new Error(NO_LIST);
  const out: Restorable[] = [];
  // An Ore Cloud from before it listed versions answers "not found".
  const versions = await d.remote.versions().catch((e) => {
    throw e instanceof SyncError && e.status === 404 ? new Error(NO_LIST) : e;
  });
  for (const v of versions) {
    const known = d.state.files[v.id];
    if (known?.path && plain(known.path)) out.push({ ...v, path: known.path, deleted: known.hash === null });
  }
  return out;
}

type RestoreDevice = Pick<Device, "state" | "remote" | "keys" | "files">;

/** Writes one earlier version back into the library and answers its path. Refuses a version the server no longer
 *  lists, and a file that changed while it was being fetched. Nothing is synced here: the next sync sends it. */
export function restore(d: RestoreDevice, blob: string): Promise<string>;
export function restore(d: RestoreDevice, blob: string, mode: "missing"): Promise<string | null>;
export async function restore(d: RestoreDevice, blob: string, mode?: "missing"): Promise<string | null> {
  const v = (await restorable(d)).find((r) => r.blob === blob);
  if (!v) throw new Error("That version is no longer kept. Run the list again to see what can be restored.");
  const before = await d.files.read(v.path);
  // A batch may be waiting on an earlier download. A new draft must never become the bytes we agree to replace.
  if (mode === "missing" && before !== null) return null;
  const file = await open(d.keys, v.id, await d.remote.blob(v.blob));
  // The path is sealed with the bytes: one that isn't this file's own never lands.
  if (file.path !== v.path) throw new Error("That version belongs to a different file.");
  if (before && (await hashOf(before)) === (await hashOf(file.bytes))) return v.path;
  try {
    await d.files.write(v.path, file.bytes, before);
  } catch (e) {
    if (e instanceof Changed) throw new Error(`${v.path} changed while it was being restored. Try again.`);
    throw e;
  }
  return v.path;
}
