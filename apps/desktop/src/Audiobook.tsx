import { listen } from "@tauri-apps/api/event";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { FillingLine, setFilling, useFilling } from "./Filling";
import { cancelOre, oreJob, type AudiobookAdded } from "./ore";

// A book's audiobook (docs/design/audiobook-sync.md): he picks the recording, the Mac hears it once (minutes for
// a long book), and the book then plays with each word lit as it is read. The wait is one at a time and lives
// here, above the Reader, so leaving the book doesn't lose sight of it.

/** The recordings `ore audiobook` takes. */
const TYPES = ["m4b", "m4a", "mp3", "wav", "aac", "aiff", "flac"];
const LABEL = "Listening to the audiobook";
const job = (id: string) => `audiobook-${id}`;
let listening: string | null = null;
let stopped = false;

/** The recording he picks in the system's Open panel; null when he cancels. */
export async function pickAudiobook(): Promise<string | null> {
  const picked = await openDialog({ multiple: false, directory: false, filters: [{ name: "Audiobook", extensions: TYPES }] });
  return Array.isArray(picked) ? (picked[0] ?? null) : picked;
}

/** Hears `path` as `id`'s audiobook. Null when he stopped it; throws what `ore audiobook` refused it with. */
export async function addAudiobook(id: string, path: string): Promise<AudiobookAdded | null> {
  if (listening) throw new Error("Ore is still listening to another audiobook. Add this one when that is done.");
  listening = id;
  stopped = false;
  setFilling({ id, done: 0, label: LABEL });
  const stop = await listen<{ done: number; of: number; label: string }>("ore-progress", ({ payload: p }) => {
    // A tutor reply streams on the same channel (its payload has no count).
    if (listening === id && typeof p.done === "number") setFilling({ id, done: p.of ? p.done / p.of : 0, label: p.label || LABEL });
  }).catch(() => () => {});
  try {
    return await oreJob<AudiobookAdded>(job(id), null, "audiobook", id, path);
  } catch (e) {
    if (stopped) return null;
    throw e;
  } finally {
    stop();
    listening = null;
    setFilling(null);
  }
}

/** Under the book's title while the Mac hears its audiobook: how far it is, and Stop. */
export function AudiobookLine({ id }: { id: string }) {
  const filling = useFilling(id);
  if (!filling || listening !== id) return null;
  return (
    <div className="page-text">
      <FillingLine filling={filling} />
      <button className="page-text-btn" onClick={() => ((stopped = true), void cancelOre(job(id)))}>
        Stop
      </button>
    </div>
  );
}
