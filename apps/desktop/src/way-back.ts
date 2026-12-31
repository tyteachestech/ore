// Back to where you were (D375): the place he was reading when he went off through the source
// (a highlight from Collected, a search result, a section, a link, a long scroll), so one press returns him,
// as Kindle and Books offer after a jump. It keeps where the trip started, not each stop: five highlights
// looked at are still one press back. It lets go once he is back there himself or has read on from where he
// landed. No DOM: the Reader feeds it scroll positions (`apps/desktop/test/way-back.test.ts`).

/** Scroll events closer together than this are one move of the hand (a flick and its glide, a held key). */
const GAP_MS = 300;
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
  /** The trip is to look something up (a passage from a question, an exercise or search, a link in the text): his
   *  reading place stays where it started until he reads on (month rehearsal). A section picked is where he goes to read. */
  let look = false;
  /** What he jumped to: where the page stood when he first moved on from it. */
  let looked: number | null = null;
  /** The page has told of the jump's own scroll: on a busy one that comes late, and is no move of his. */
  let landed = true;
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
    /** He is away only to look something up. */
    get looking() {
      return from !== null && look;
    },
    /** Which way that place is from `top`. */
    dir: (top: number): "up" | "down" => ((from ?? 0) < top ? "up" : "down"),
    /** Before the page jumps from `top`, at time `now` (ms). `toLook`: a jump to look something up. */
    jump(top: number, now: number, toLook = false) {
      if (from === null) from = top;
      look = toLook;
      looked = null;
      landed = false;
      last = landing = top;
      lastAt = now;
      move = { start: top, far: true };
    },
    /** A look-up inside the trip under way is over (the title renamed from down the page): what the trip was for before it. */
    resume(toLook: boolean) {
      look = toLook;
    },
    /** The page was put at `top` by something other than him (it opened at his place, the text reflowed, the
     *  voice it follows moved on): the scroll that follows is no move of his. `place`: where the place he left
     *  is now, when a reflow moved it. */
    put(top: number, now: number, place?: number) {
      if (from !== null && place !== undefined) from = place;
      landing += top - last;
      if (looked !== null) looked += top - last;
      last = top;
      lastAt = now;
      move = { start: top, far: move.far };
      trail = [];
    },
    /** The page scrolled to `top`. */
    scroll(top: number, now: number) {
      if (now - lastAt > GAP_MS) (looked ??= landed ? last : null), (move = { start: last, far: false }), (trail = []);
      landed = true;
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
        if (from === null) (from = move.start), (look = false);
      }
      if (from === null) return;
      if (move.far) landing = top;
      if (Math.abs(top - from) >= NEAR * h) away = true;
      if (!move.far && Math.abs(top - landing) > READ_ON * h) drop();
    },
    /** He highlighted something at `top`: more than a screen from what he looked up, he is reading there now. */
    marked(top: number) {
      if (looked !== null && Math.abs(top - looked) > screen()) look = false;
    },
    /** The scrolling stopped at `top`: back at the place, or a jump that went nowhere far (a highlight on the
     *  same screen), and there is nothing left to go back to. Passing the place mid-scroll keeps it, and so does
     *  the rest of an earlier scroll told after the next jump has begun. */
    settle(top: number) {
      if (from !== null && landed && Math.abs(top - from) < NEAR * screen()) drop();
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
