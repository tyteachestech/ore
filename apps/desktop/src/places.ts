import { ore, type SourceList } from "./ore";
import { load, save } from "./util";

// Where he stopped in each source, the same on his Mac and iPhone (D468; packages/core/src/places.ts). The
// screens read this device's own copy, as before; a place he moved to later on the other device replaces it as the
// source list is read.

export type Place = SourceList["places"][number];
const keys = (id: string) => ({
  scroll: `ore.scroll.${id}`, place: `ore.place.${id}`, talk: `ore.talk.${id}`, pos: `ore.pos.${id}`, stopped: `ore.stopped.${id}`, read: `ore.read.${id}`,
  /** When he moved to it, here or on the other device. */
  moved: `ore.moved.${id}`,
});
/** A newer place came for the source in `detail`. The page that shows it goes there, or refuses it for now
 *  (`preventDefault`): then nothing is kept, and the next read of the list brings it again. */
export const PLACE_CAME = "ore:place-came";

/** Moved here, and not in the library yet: kept past a quit, or an iPhone that shut the app before it was saved. */
const UNSENT = "ore.unsent";
const unsent = () => (load(UNSENT) ?? "").split(" ").filter(Boolean);
const setUnsent = (id: string, on: boolean) => save(UNSENT, [...unsent().filter((x) => x !== id), ...(on ? [id] : [])].join(" "));

/** Places the page refused, until it takes them or he has moved on here. */
const refused = new Map<string, Place>();

/** The passage a place is at, and how far into it; at the source's top there is none. */
type Spot = [passage: string, at: number];
const spot = (scroll: number, place: string | null): Spot => {
  const m = scroll > 0 ? place?.match(/^([^:]*):([\d.]+)/) : null;
  return m ? [m[1]!, Number(m[2])] : ["", 0];
};
const apart = (a: Spot, b: Spot) => a[0] !== b[0] || Math.abs(a[1] - b[1]) >= 0.1;
/** Where each source stood when it was put at its place, or he last moved: what a move is measured from. */
const stood = new Map<string, Spot>();

/** The page was put at his place, not by him. It can stand a little above it: a taller window reaches the text's end sooner. */
export const standAt = (id: string, scroll: number, place: string | null) => void stood.set(id, spot(scroll, place));

/** His place now. Only one on another passage, or on through a long one, is a move: newer than what the other device
 *  knows. `talk` is where he scrolled a video's transcript to in its own box, if he did: moving there is a move too.
 *  `pos` is null while a long text is still being drawn: a move is counted once it is known. */
export function keepSpot(id: string, at: { scroll: number; place: string | null; pos: number | null; talk?: string | null }, shared = true): void {
  const k = keys(id);
  const was = stood.get(id) ?? spot(Number(load(k.scroll)), load(k.place));
  const talked = !!at.talk && apart(spot(1, load(k.talk)), spot(1, at.talk));
  if (talked) save(k.talk, at.talk!);
  save(k.scroll, String(Math.round(at.scroll)));
  // None above the first line: he is back at the top, not where he was before.
  save(k.place, at.place ?? "");
  if (at.pos === null) return void stood.set(id, was);
  save(k.pos, at.pos.toFixed(3));
  if (!shared) return;
  const now = spot(at.scroll, at.place);
  if (!talked && !apart(was, now)) return void stood.set(id, was);
  stood.set(id, now);
  movedNow(id);
}

/** The transcript follows the sound again: where he had scrolled it to goes, on his other device too. */
export function followTalk(id: string): void {
  const k = keys(id);
  if (!load(k.talk)) return;
  save(k.talk, "");
  if (load(k.moved)) movedNow(id);
}

function movedNow(id: string): void {
  const k = keys(id);
  // Later than any place he moved on from, though the other device's clock runs ahead of this one.
  const known = [load(k.moved), refused.get(id)?.at].map((t) => (Date.parse(t ?? "") || 0) + 1);
  save(k.moved, new Date(Math.max(Date.now(), ...known)).toISOString());
  setUnsent(id, true);
}

/** Saves to the library where he has moved to: as he leaves a source, the window or the app. One that fails is saved
 *  the next time he does or the list is read; it costs a scroll, not worth a word. */
export const sendPlaces = () => Promise.all(unsent().map(async (id) => {
  const k = keys(id), moved = load(k.moved), down = Number(load(k.scroll)) > 0, place = down && load(k.place);
  if (!moved) return;
  // With the page at its top, how far the sound has carried the transcript is no place on it.
  const pos = down || load(k.talk) ? load(k.pos) : null;
  const more = Object.entries({ "--at": place, "--talk": load(k.talk), "--stopped": load(k.stopped), "--read": load(k.read) }).flatMap(([flag, v]) => (v ? [flag, v] : []));
  await ore("place", id, "--pos", pos ?? "0", "--moved", moved, ...more).then(() => load(k.moved) === moved && setUnsent(id, false), () => {});
}));

/** Takes the places he moved to later on another device. */
export function takePlaces(places: Place[] = []): void {
  for (const p of places) {
    const k = keys(p.id), moved = load(k.moved);
    // Nor one older than a place the page refused, when the file that held that one can't be read just now.
    if (p.at <= (moved ?? "") || p.at < (refused.get(p.id)?.at ?? "")) continue;
    // A place kept before they were shared has no time: the further one stands, until he moves in either.
    if (!moved && Number(load(k.pos)) > p.pos) {
      save(k.moved, p.at);
      continue;
    }
    const was = stood.get(p.id);
    if (!dispatchEvent(new CustomEvent(PLACE_CAME, { detail: p, cancelable: true }))) {
      refused.set(p.id, p);
      continue;
    }
    refused.delete(p.id);
    // No page went there and stood anew: the next one to open does.
    if (stood.get(p.id) === was) stood.delete(p.id);
    // No distance to go by: a page is another height here. 1 says to go by the passage, or by how far down it was.
    // Down the transcript alone, the page itself is at its top.
    save(k.scroll, p.place || (p.pos > 0 && !p.talk) ? "1" : "0");
    save(k.place, p.place ?? "");
    save(k.pos, p.pos.toFixed(3));
    save(k.talk, p.talk ?? ""); // none: he played on, and the transcript follows the sound
    if (p.stopped) save(k.stopped, String(p.stopped));
    if (p.read && p.read > Number(load(k.read))) save(k.read, String(p.read));
    save(k.moved, p.at);
    setUnsent(p.id, false);
  }
}

/** A place the page refused, once it can go there or he leaves the source: older than a move he made here since, it is let go. */
export function takeRefused(id: string): void {
  const p = refused.get(id);
  refused.delete(id);
  if (p) takePlaces([p]);
}
