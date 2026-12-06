import { listen } from "@tauri-apps/api/event";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useSyncExternalStore } from "react";
import { cancelOre, oreJob, type AudiobookAdded } from "./ore";
import type { Progress } from "./Toast";

// A book's audiobook (docs/design/audiobook-sync.md): he picks the recording, the Mac hears it once (minutes for
// a long book), and the book then plays with each word lit as it is read. The wait is one at a time and lives
// here, above the Reader, so leaving the book doesn't end it.

/** The recordings `ore audiobook` takes. */
const TYPES = ["m4b", "m4a", "mp3", "wav", "aac", "aiff", "flac"];
/** The label on every step `ore audiobook` reports: its wait is told from an add's on the same channel by it. */
export const AUDIOBOOK_LABEL = "Listening to the audiobook";
const LABEL = AUDIOBOOK_LABEL;
const job = (id: string) => `audiobook-${id}`;
let listening: string | null = null;
/** Why another audiobook can't be added now (one is heard at a time), or null. */
export const audiobookBusy = () => (listening ? "Ore is still listening to another audiobook. Add this one when that is done." : null);

/** How many times each source's audiobook has changed here (heard, removed, put back): the Reader showing that
 *  source reads it again, whichever screen he was on when the listening ended. */
const changed = new Map<string, number>();
const subs = new Set<() => void>();
export function audiobookChanged(id: string): void {
  changed.set(id, (changed.get(id) ?? 0) + 1);
  for (const s of subs) s();
}
export const useAudiobookChanged = (id: string) => useSyncExternalStore((s) => (subs.add(s), () => void subs.delete(s)), () => changed.get(id) ?? 0);

/** The recording he picks in the system's Open panel, or every part of a book kept in many files (⌘A in its
 *  folder: the panel takes files or folders, not both); null when he cancels. */
export async function pickAudiobook(): Promise<string[] | null> {
  const picked = await openDialog({ multiple: true, directory: false, filters: [{ name: "Audiobook", extensions: TYPES }] });
  const paths = [picked ?? []].flat();
  return paths.length ? paths : null;
}

/** The toast slot of the wait and of how it ended: an add's toast and this one never take each other's place. */
export const AUDIOBOOK_SLOT = "audiobook";

/** Hears `paths` (one file, or a book's parts) as `id`'s audiobook. Null when he stopped it; throws what `ore audiobook` refused it with.
 *  The wait is a toast at the foot of the window, with its bar and Cancel, so he sees it from anywhere in the book
 *  and on any screen (a line under the title was out of sight from the middle of a book: F-new-audiobook-wait-unseen).
 *  The caller ends it with a `notify` in `AUDIOBOOK_SLOT`, which turns it into the result in place. */
export async function addAudiobook(id: string, paths: string[], progress: Progress): Promise<AudiobookAdded | null> {
  listening = id;
  let stopped = false;
  const cancel = () => ((stopped = true), void cancelOre(job(id)));
  const say = (done?: number) => progress(`${LABEL}…`, done, cancel, "Keep Ore open to finish.", AUDIOBOOK_SLOT);
  say();
  const stop = await listen<{ done: number; of: number; label: string }>("ore-progress", ({ payload: p }) => {
    // A tutor reply streams on the same channel (its payload has no count).
    // An add's steps come on it too (a podcast added meanwhile): only this wait's own label counts.
    if (!stopped && p.label === LABEL && typeof p.done === "number") say(p.of ? p.done / p.of : 0);
  }).catch(() => () => {});
  try {
    const r = await oreJob<AudiobookAdded>(job(id), null, "audiobook", id, ...paths);
    audiobookChanged(id);
    return r;
  } catch (e) {
    if (stopped) return null;
    throw e;
  } finally {
    stop();
    listening = null;
  }
}
