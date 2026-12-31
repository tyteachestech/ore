import { expect, test } from "bun:test";
import { wayBack } from "../src/way-back";

test("a title renamed on the way (a look-up inside the trip) leaves the trip what it was", () => {
  const w = wayBack(() => 800);
  w.jump(0, 0); // a section he goes to read
  w.jump(4000, 1000, true);
  expect(w.looking).toBe(true);
  w.resume(false);
  expect([w.going, w.looking]).toEqual([true, false]);
});

// A screen 800 tall. `glide` is one move of the hand: scroll events a frame apart.
const SCREEN = 800;
function reader() {
  const w = wayBack(() => SCREEN);
  let now = 0;
  let top = 0;
  return {
    w,
    get top() {
      return top;
    },
    /** A pause between moves: he reads. */
    rest: () => (w.settle(top), void (now += 2000)),
    /** Reading to `to`: short moves with a pause after each. */
    read(to: number) {
      while (top !== to) {
        this.glide(top + Math.sign(to - top) * Math.min(300, Math.abs(to - top)));
        this.rest();
      }
    },
    glide(to: number) {
      const step = (to - top) / 10;
      for (let i = 0; i < 10; i++) w.scroll((top += step), (now += 16));
    },
    /** The page is put somewhere for him. */
    put(to: number) {
      w.put((top = to), now);
      w.scroll(top, (now += 16));
    },
    /** A jump (a highlight, a section, a link): told first, then the page moves at once. */
    jump(to: number, look = false) {
      w.jump(top, now, look);
      w.scroll((top = to), (now += 16));
    },
  };
}

test("reading down the page offers nothing", () => {
  const r = reader();
  for (let y = 300; y <= 9000; y += 300) {
    r.glide(y);
    r.rest();
    expect(r.w.from).toBeNull();
  }
});

test("a jump keeps the place he left, and which way it is", () => {
  const r = reader();
  r.read(1200);
  r.jump(200);
  expect(r.w.from).toBe(1200);
  expect(r.w.dir(r.top)).toBe("down");
  r.rest();
  r.jump(9000);
  expect(r.w.dir(r.top)).toBe("up");
});

test("several stops are one trip: it goes back to where the trip started", () => {
  const r = reader();
  r.read(1000);
  r.jump(6000);
  r.rest();
  r.jump(3000);
  r.rest();
  r.jump(12000);
  expect(r.w.from).toBe(1000);
});

test("a jump to something on the same screen leaves nothing behind", () => {
  const r = reader();
  r.read(1000);
  r.jump(1200);
  expect(r.w.from).toBeNull();
  r.rest();
  r.rest();
  // Reading on half a screen later must not bring it up.
  r.glide(1700);
  expect(r.w.from).toBeNull();
});

test("a long scroll in one move is a trip; rereading there keeps the way back", () => {
  const r = reader();
  r.read(4600);
  r.glide(400); // back up to an earlier paragraph, past where he was, in one move
  expect(r.w.from).toBe(4600);
  r.rest();
  r.glide(4600 + 3000); // and far down past it again
  r.rest();
  r.glide(1500);
  expect(r.w.from).toBe(4600);
  r.rest();
  r.glide(1800); // rereading: a short move
  expect(r.w.from).toBe(4600);
});

test("scrolling back to the place himself lets it go", () => {
  const r = reader();
  r.read(4000);
  r.jump(500);
  r.rest();
  r.glide(3900);
  expect(r.w.from).toBe(4000); // still moving: it may be on his way past
  r.rest();
  expect(r.w.from).toBeNull();
});

test("reading on from where he landed lets it go", () => {
  const r = reader();
  r.read(1000);
  r.jump(20000);
  for (let y = 20300; y <= 20000 + 3 * SCREEN; y += 300) {
    r.rest();
    r.glide(y);
    expect(r.w.from).toBe(1000);
  }
  r.rest();
  r.glide(20000 + 3 * SCREEN + 100);
  expect(r.w.from).toBeNull();
});

test("pressing the chip ends the trip, and the scroll back does not start one", () => {
  const r = reader();
  r.read(1000);
  r.jump(20000);
  r.rest();
  r.w.take(1000, 1e9);
  r.w.scroll(1000, 1e9 + 400); // told of it late, by a busy page
  expect(r.w.from).toBeNull();
});

test("the page put somewhere for him (opened at his place, a reflow) is no trip, and the place he left moves with the text", () => {
  const r = reader();
  r.put(30000);
  expect(r.w.from).toBeNull();
  r.rest();
  r.jump(1000);
  r.rest();
  // The pane narrowed: everything is a tenth further down, the place he left too.
  r.w.put(1100, 1e6, 33000);
  r.w.scroll(1100, 1e6 + 16);
  expect(r.w.from).toBe(33000);
  expect(r.w.dir(1100)).toBe("down");
  // Back at the place where it is now, not where it was.
  r.w.scroll(30000, 2e6);
  r.w.settle(30000);
  expect(r.w.from).toBe(33000);
  r.w.scroll(32900, 3e6);
  r.w.settle(32900);
  expect(r.w.from).toBeNull();
});

test("a page that followed the voice, then scrolled a little by hand, is no trip", () => {
  const r = reader();
  r.read(600);
  // Read aloud: the page is put further on, many times.
  for (let y = 900; y <= 9000; y += 300) r.put(y);
  r.rest();
  r.glide(9200);
  expect(r.w.from).toBeNull();
});

// F959: a wheel nudged every half second (WebKit glides each notch for 200 ms, so the events
// never stop for 300 ms), a slow drag on the trackpad or a held ↓ is reading, however far it gets.
test("a slow steady scroll is reading however long it runs, and a flick out of it is still a trip from where the flick began", () => {
  const w = wayBack(() => SCREEN);
  let now = 0;
  let top = 0;
  // Five screens at a screen every eight seconds, never pausing.
  while (top < 5 * SCREEN) w.scroll((top += 1.6), (now += 16));
  expect(w.going).toBe(false);
  expect(w.from).toBeNull();
  // Then, with no pause, a flick three screens on.
  const began = top;
  for (let i = 0; i < 30; i++) w.scroll((top += 80), (now += 16));
  expect(w.from).not.toBeNull();
  expect(Math.abs(w.from! - began)).toBeLessThan(SCREEN);
});

test("a jump to look something up is told from one to a section he picks, and ends when he reads on or is back", () => {
  // A look, then a long flick to look around it: still a look.
  const s = reader();
  s.read(1200);
  s.jump(9000, true);
  s.rest();
  s.glide(12000);
  s.rest();
  expect(s.w.looking).toBe(true);
  // Reading on from there makes it his place; so does picking a section.
  s.read(12000 + 3.5 * SCREEN);
  expect(s.w.looking).toBe(false);
  s.jump(1200, true);
  expect(s.w.looking).toBe(true);
  s.jump(5000);
  expect(s.w.looking).toBe(false);
  // A long scroll of his own is no look.
  const t = reader();
  t.glide(9000);
  expect([t.w.going, t.w.looking]).toEqual([true, false]);
});

test("a highlight made after he scrolls on from what he looked up makes that his place, and one made on what he looked up doesn't", () => {
  const s = reader();
  s.read(1200);
  s.jump(9000, true);
  s.rest();
  s.w.marked(s.top);
  expect(s.w.looking).toBe(true);
  s.glide(9300);
  s.rest();
  s.w.marked(s.top);
  expect(s.w.looking).toBe(true);
  // One quick scroll back up, past where he was, to the section he goes on with.
  s.glide(4000);
  s.rest();
  expect(s.w.looking).toBe(true);
  s.w.marked(s.top);
  expect(s.w.looking).toBe(false);
  // The way back stays offered.
  expect(s.w.from).toBe(1200);
});

test("a highlight on what he looked up is still that when a busy page tells of the jump's scroll late", () => {
  const s = reader();
  s.read(1200);
  s.w.jump(1200, 1e6, true);
  s.w.scroll(9000, 1e6 + 400);
  s.w.marked(9000);
  expect(s.w.looking).toBe(true);
  // Read on from there, it is his place as before.
  s.w.scroll(9300, 1e6 + 2000);
  s.w.scroll(10500, 1e6 + 4000);
  s.w.marked(10500);
  expect(s.w.looking).toBe(false);
});

test("a highlight on what he looked up is still that after the page reflowed under it", () => {
  const s = reader();
  s.read(1200);
  s.jump(3000, true);
  s.rest();
  s.glide(3010);
  s.rest();
  s.w.put(5100, 1e6);
  s.w.marked(5100);
  expect(s.w.looking).toBe(true);
});

test("the rest after one look-up, told once the next has begun but not scrolled, doesn't end the trip (F-new-rest-between-looks)", () => {
  const w = wayBack(() => 800);
  w.put(1000, 0);
  w.jump(1000, 1000, true); // a question's passage, on the same screen
  w.scroll(1200, 1010);
  w.jump(1200, 1300, true); // the next question's, further up
  w.settle(1200); // the first one's rest
  w.scroll(20, 1320);
  expect(w.looking).toBe(true);
  expect(w.from).toBe(1000);
});
