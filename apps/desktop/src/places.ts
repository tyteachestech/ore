import { ore, type SourceList } from "./ore";
import { load, save } from "./util";

// Where he stopped in each source, the same on his Mac and iPhone (D-new-one-place; packages/core/src/places.ts). The
// screens read this device's own copy, as before; a place he moved to later on the other device replaces it as the
// source list is read.

const keys = (id: string) => ({ scroll: `ore.scroll.${id}`, place: `ore.place.${id}`, pos: `ore.pos.${id}`, moved: `ore.moved.${id}` });
/** This device took a newer place for the source in `detail`. */
export const PLACE_CAME = "ore:place-came";

/** Moved here since they were last saved to the library. */
const moved = new Set<string>();

/** The passage a place is at, and how far into it; at the source's top there is none. */
const spot = (scroll: string | null, place: string | null): [string, number] => {
  const m = Number(scroll) > 0 ? place?.match(/^([^:]*):([\d.]+)/) : null;
  return m ? [m[1]!, Number(m[2])] : ["", 0];
};

/** His place now. The page put back where it was (the source opening, pictures loading above it) is no move: only one
 *  to another passage, or on through a long one, is newer than what the other device knows. */
export function keepSpot(id: string, at: { scroll: number; place: string | null; pos: number | null }): void {
  const k = keys(id);
  const was = spot(load(k.scroll), load(k.place));
  save(k.scroll, String(Math.round(at.scroll)));
  if (at.place) save(k.place, at.place);
  if (at.pos !== null) save(k.pos, at.pos.toFixed(3));
  const now = spot(load(k.scroll), at.place);
  if (was[0] === now[0] && Math.abs(was[1] - now[1]) < 0.1) return;
  save(k.moved, new Date().toISOString());
  moved.add(id);
}

/** Saves to the library where he has moved to since: as he leaves a source, the window or the app. */
export function sendPlaces(): void {
  for (const id of moved) {
    moved.delete(id);
    const k = keys(id);
    const at = Number(load(k.scroll)) > 0 ? load(k.place) : null;
    // One that fails is saved with his next move; losing it costs a scroll, not worth a word.
    void ore("place", id, "--pos", load(k.pos) ?? "0", "--moved", load(k.moved)!, ...(at ? ["--at", at] : [])).catch(() => {});
  }
}

/** Takes the places he moved to later on another device. */
export function takePlaces(places: SourceList["places"] = []): void {
  for (const p of places) {
    const k = keys(p.id);
    if (p.at <= (load(k.moved) ?? "")) continue;
    // No distance to go by: a page is another height here. Any but 0 says there is a place.
    save(k.scroll, p.place ? "1" : "0");
    if (p.place) save(k.place, p.place);
    save(k.pos, p.pos.toFixed(3));
    save(k.moved, p.at);
    moved.delete(p.id);
    dispatchEvent(new CustomEvent(PLACE_CAME, { detail: p.id }));
  }
}
