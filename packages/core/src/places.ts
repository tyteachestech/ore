import { join } from "node:path";
import { deviceLog, logFiles, readJsonl, writeAtomic } from "./fsutil.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";

// Where he stopped in each source, so his Mac and iPhone open it at the same spot (D468). Each device
// writes only its own file, `reading/places.<device>.jsonl`, so two that move at once never touch one file; the
// latest move of a source wins when they are read. A lost or damaged file costs a scroll, so nothing is refused for one.

export interface Place {
  id: string;
  /** When he moved there, not when it was saved: an older move that arrives late never wins. */
  at: string;
  /** How far down, 0 to 1, for Continue reading. */
  pos: number;
  /** The passage at the top of his view, as the app writes it (`placeAt`, reading.ts); none at the source's top. */
  place?: string;
  /** The passage at the top of a video's transcript where it scrolls in its own box, if he scrolled it. */
  talk?: string;
  /** Offsets in the text: where he stopped, for the question after a week away (D408), and how far he has read (D382). */
  stopped?: number;
  read?: number;
}

/** Sources kept per device, the latest moved first. For now: each save sends the whole file, and a device that has
 *  taken a place keeps its own copy. */
const KEPT = 100;

const log = (lib: Library) => join(lib.root, "reading", "places.jsonl");

function latest(places: Place[]): Place[] {
  const by = new Map<string, Place>();
  for (const p of places) {
    if (typeof p.id !== "string" || typeof p.at !== "string" || Number.isNaN(Date.parse(p.at)) || typeof p.pos !== "number") continue;
    if (p.at >= (by.get(p.id)?.at ?? "")) by.set(p.id, p);
  }
  return [...by.values()].sort((a, b) => b.at.localeCompare(a.at));
}

/** What can't be read now (still in iCloud, no permission) never holds up the source list. */
const orNone = <T>(read: () => T[]): T[] => {
  try {
    return read();
  } catch {
    return [];
  }
};

/** His last place in each source, across his devices. */
export const readPlaces = (lib: Library): Place[] =>
  latest(orNone(() => logFiles(log(lib))).flatMap((file) => orNone(() => readJsonl<Place>(file))));

export function savePlace(lib: Library, place: Place): Promise<void> {
  return withLock(paths.lock(lib), () => {
    const own = deviceLog(log(lib));
    // One it can't read now is not one to write over: the app saves again later.
    writeAtomic(own, latest([...readJsonl<Place>(own), place]).slice(0, KEPT).map((p) => JSON.stringify(p) + "\n").join(""));
  });
}
