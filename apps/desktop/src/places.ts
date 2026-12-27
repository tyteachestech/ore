import { ore, type SourceList } from "./ore";
import { load, save } from "./util";

// Where he stopped in each source, the same on his Mac and iPhone (D-new-one-place; packages/core/src/places.ts). The
// screens read this device's own copy, as before; a place he moved to later on the other device replaces it as the
// source list is read.

export type Place = SourceList["places"][number];
const keys = (id: string) => ({
  scroll: `ore.scroll.${id}`, place: `ore.place.${id}`, pos: `ore.pos.${id}`, stopped: `ore.stopped.${id}`, read: `ore.read.${id}`,
  /** When he moved to it, here or on the other device. */
  moved: `ore.moved.${id}`,
});
/** A newer place came for the source in `detail`. The page that shows it goes there, or refuses it for now
 *  (`preventDefault`): then nothing is kept, and the next read of the list brings it again. */
export const PLACE_CAME = "ore:place-came";

/** Moved here, and not in the library yet. */
const unsent = new Set<string>();

/** The passage a place is at, and how far into it; at the source's top there is none. */
type Spot = [passage: string, at: number];
const spot = (scroll: number, place: string | null): Spot => {
  const m = scroll > 0 ? place?.match(/^([^:]*):([\d.]+)/) : null;
  return m ? [m[1]!, Number(m[2])] : ["", 0];
};
/** Where each source stood when it was put at its place, or he last moved: what a move is measured from. */
const stood = new Map<string, Spot>();

/** The page was put at his place, not by him. It can stand a little above it: a taller window reaches the text's end sooner. */
export const standAt = (id: string, scroll: number, place: string | null) => void stood.set(id, spot(scroll, place));

/** His place now. Only one on another passage, or on through a long one, is a move: newer than what the other device knows. */
export function keepSpot(id: string, at: { scroll: number; place: string | null; pos: number | null }): void {
  const k = keys(id);
  const was = stood.get(id) ?? spot(Number(load(k.scroll)), load(k.place));
  save(k.scroll, String(Math.round(at.scroll)));
  if (at.place) save(k.place, at.place);
  if (at.pos !== null) save(k.pos, at.pos.toFixed(3));
  const now = spot(at.scroll, at.place);
  if (was[0] === now[0] && Math.abs(was[1] - now[1]) < 0.1) return void stood.set(id, was);
  stood.set(id, now);
  // Later than the place he moved on from, though the other device's clock runs ahead of this one.
  save(k.moved, new Date(Math.max(Date.now(), (Date.parse(load(k.moved) ?? "") || 0) + 1)).toISOString());
  unsent.add(id);
}

/** Saves to the library where he has moved to: as he leaves a source, the window or the app. One that fails is saved
 *  the next time he does; it costs a scroll, not worth a word. */
export const sendPlaces = () => Promise.all([...unsent].map(async (id) => {
  const k = keys(id), moved = load(k.moved), place = Number(load(k.scroll)) > 0 && load(k.place);
  if (!moved) return;
  const more = Object.entries({ "--at": place, "--stopped": load(k.stopped), "--read": load(k.read) }).flatMap(([flag, v]) => (v ? [flag, v] : []));
  await ore("place", id, "--pos", load(k.pos) ?? "0", "--moved", moved, ...more).then(() => load(k.moved) === moved && unsent.delete(id), () => {});
}));

/** Takes the places he moved to later on another device. */
export function takePlaces(places: Place[] = []): void {
  for (const p of places) {
    const k = keys(p.id), moved = load(k.moved);
    if (p.at <= (moved ?? "")) continue;
    // A place kept before they were shared has no time: the further one stands, until he moves in either.
    if (!moved && Number(load(k.pos)) > p.pos) continue;
    const was = stood.get(p.id);
    if (!dispatchEvent(new CustomEvent(PLACE_CAME, { detail: p, cancelable: true }))) continue;
    // No page went there and stood anew: the next one to open does.
    if (stood.get(p.id) === was) stood.delete(p.id);
    // No distance to go by: a page is another height here. Any but 0 says there is a place.
    save(k.scroll, p.place ? "1" : "0");
    if (p.place) save(k.place, p.place);
    save(k.pos, p.pos.toFixed(3));
    if (p.stopped) save(k.stopped, String(p.stopped));
    if (p.read && p.read > Number(load(k.read))) save(k.read, String(p.read));
    save(k.moved, p.at);
    unsent.delete(p.id);
  }
}
