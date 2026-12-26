// Back to where you were (D375): the place he was reading when he went off through the source
// (a highlight from Collected, a search result, a section, a link, a long scroll), so one press returns him,
// as Kindle and Books offer after a jump. It keeps where the trip started, not each stop: five highlights
// looked at are still one press back. It lets go once he is back there himself or has read on from where he
// landed. No DOM: the Reader feeds it scroll positions (`apps/desktop/test/way-back.test.ts`).

/** Scroll events closer together than this are one move of the hand (a flick and its glide, a held key). */
const GAP_MS = 300;
/** A busy page may tell of a jump's own scroll this much later still. */
const LATE_MS = 1000;
/** One move this many screens long is a trip, not reading. */
const FAR = 2;
/** And that far within this long: a move that never stops but goes slower (a wheel nudged as he reads, a slow drag,
 *  a held ↓) is reading, and brought the chip up two screens down the page (F959). */
const FAST_MS = 4000;
/** Read on this many screens from where he landed, and he is reading there now. */
const READ_ON = 3;
/** Within this much of a screen of the place, he is back. */
const NEAR = 0.5;

/** `screen`: the height of the text in view, in the same units as the positions. */
export function wayBack(screen: () => number) {
  /** Where the trip started; null when there is none. */
  let from: number | null = null;
  /** He has been further than `NEAR` from it: until then there is nothing to offer. */
  let away = false;
  /** Where the last trip put him down: reading on is measured from here. */
  let landing = 0;
  let last = 0;
  let lastAt = -Infinity;
  /** The move under way: where it began, and whether it is a trip. */
  let move = { start: 0, far: false };
  /** Where the move under way has been in the last `FAST_MS`, oldest first: its start is the oldest of them. */
  let trail: [at: number, top: number][] = [];
  const drop = () => ((from = null), (away = false));

  return {
    /** Where the chip goes back to: null while there is nothing to go back to. */
    get from() {
      return away ? from : null;
    },
    /** A trip is under way, shown yet or not. */
    get going() {
      return from !== null;
    },
    /** Which way that place is from `top`. */
    dir: (top: number): "up" | "down" => ((from ?? 0) < top ? "up" : "down"),
    /** Before the page jumps from `top`, at time `now` (ms). */
    jump(top: number, now: number) {
      if (from === null) from = top;
      last = landing = top;
      lastAt = now + LATE_MS;
      move = { start: top, far: true };
    },
    /** The page was put at `top` by something other than him (it opened at his place, the text reflowed, the
     *  voice it follows moved on): the scroll that follows is no move of his. `place`: where the place he left
     *  is now, when a reflow moved it. */
    put(top: number, now: number, place?: number) {
      if (from !== null && place !== undefined) from = place;
      landing += top - last;
      last = top;
      lastAt = now;
      move = { start: top, far: move.far };
      trail = [];
    },
    /** The page scrolled to `top`. */
    scroll(top: number, now: number) {
      if (now - lastAt > GAP_MS) (move = { start: last, far: false }), (trail = []);
      if (!move.far) {
        if (!trail.length) trail = [[now, last]];
        while (trail.length > 1 && now - trail[0]![0] > FAST_MS) trail.shift();
        move.start = trail[0]![1];
        trail.push([now, top]);
      }
      last = top;
      lastAt = now;
      const h = screen();
      if (!move.far && Math.abs(top - move.start) >= FAR * h) {
        move.far = true;
        if (from === null) from = move.start;
      }
      if (from === null) return;
      if (move.far) landing = top;
      if (Math.abs(top - from) >= NEAR * h) away = true;
      if (!move.far && Math.abs(top - landing) > READ_ON * h) drop();
    },
    /** The scrolling stopped at `top`: back at the place, or a jump that went nowhere far (a highlight on the
     *  same screen), and there is nothing left to go back to. Passing the place mid-scroll keeps it. */
    settle(top: number) {
      if (from !== null && Math.abs(top - from) < NEAR * screen()) drop();
    },
    /** He pressed the chip and the page is back at `top`: the trip is over, and word of that scroll starts no new one,
     *  however late a busy page tells it. */
    take(top: number, now: number) {
      drop();
      last = top;
      lastAt = now;
      move = { start: top, far: true };
    },
  };
}
