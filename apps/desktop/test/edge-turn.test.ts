import { afterAll, afterEach, beforeEach, describe, expect, jest, test } from "bun:test";

// Reduce Motion: a turn lands at once, so the test needs no frames.
const g = globalThis as Record<string, unknown>;
const had = g.matchMedia;
g.matchMedia = () => ({ matches: true });
afterAll(() => void (g.matchMedia = had));
const { curve, edgeDir, edgeTurn, turnBy, HOLD, EDGE } = await import("../src/edge-turn");

const band = { top: 100, bottom: 700 };

// The waits are the test's own clock, moved by hand: slept in real time (14 waits, 9 s), a busy machine that woke
// 300 ms late would have turned a page the test says stays put.
beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());
const wait = (ms: number) => void jest.advanceTimersByTime(ms);

describe("a selection held at the screen's edge turns the page", () => {
  test("only the bottom and top strips turn, and nothing off the pane (the Mac scrolls that itself)", () => {
    expect(edgeDir(699, band)).toBe(1);
    expect(edgeDir(700 - EDGE, band)).toBe(1);
    expect(edgeDir(700 - EDGE - 1, band)).toBe(0);
    expect(edgeDir(400, band)).toBe(0);
    expect(edgeDir(101, band)).toBe(-1);
    expect(edgeDir(701, band)).toBe(0);
    expect(edgeDir(99, band)).toBe(0);
  });

  test("a turn is a screen less two lines, and stops at the text's end", () => {
    expect(turnBy(1, { scrollTop: 0, scrollHeight: 5000, clientHeight: 600 })).toBe(544);
    expect(turnBy(1, { scrollTop: 4300, scrollHeight: 5000, clientHeight: 600 })).toBe(100);
    expect(turnBy(1, { scrollTop: 4400, scrollHeight: 5000, clientHeight: 600 })).toBe(0);
    expect(turnBy(-1, { scrollTop: 200, scrollHeight: 5000, clientHeight: 600 })).toBe(-200);
  });

  const pane = () => {
    const el = { scrollTop: 0, scrollHeight: 5000, clientHeight: 600, getBoundingClientRect: () => band } as unknown as HTMLElement;
    const extended: [number, number][] = [];
    const turn = edgeTurn({ scroller: el, extend: (x, y) => extended.push([x, y]) });
    return { el, extended, turn };
  };

  test("it waits a moment first, then turns and carries the selection to the words under the pointer, and again after another moment", () => {
    const { el, extended, turn } = pane();
    turn.aim(300, 690);
    wait(HOLD / 2);
    expect(el.scrollTop).toBe(0); // a highlight that only ends on the last line stays put
    turn.aim(320, 692); // moving along the edge keeps the wait
    wait(HOLD / 2 + 250);
    expect(el.scrollTop).toBe(544);
    expect(extended).toEqual([[320, 692]]);
    wait(HOLD);
    expect(el.scrollTop).toBe(1088);
    turn.stop();
  });

  test("leaving the edge or letting go before the moment turns nothing", () => {
    const { el, turn } = pane();
    turn.aim(300, 690);
    wait(HOLD / 2);
    turn.aim(300, 400);
    turn.aim(300, 690); // back again: a new wait
    wait(HOLD / 2 + 60);
    expect(el.scrollTop).toBe(0);
    turn.stop();
    wait(HOLD / 2 + 60);
    expect(el.scrollTop).toBe(0);
  });

  test("a selection's end only turns on and its start only back", () => {
    const { el, turn } = pane();
    el.scrollTop = 1000;
    turn.aim(300, 110, 1); // the end, dragged up to the top: no turn back
    wait(HOLD + 60);
    expect(el.scrollTop).toBe(1000);
    turn.aim(300, 111, -1); // the start held there turns back
    wait(HOLD + 250);
    expect(el.scrollTop).toBe(456);
    turn.stop();
  });
});

test("a page that scrolls by itself while the edge waits (the Mac's own drag scrolling) is left to it", () => {
  const el = { scrollTop: 0, scrollHeight: 5000, clientHeight: 600, getBoundingClientRect: () => band } as unknown as HTMLElement;
  const turn = edgeTurn({ scroller: el, extend: () => {} });
  turn.aim(300, 690);
  wait(HOLD / 2);
  el.scrollTop = 40;
  wait(HOLD / 2 + 60);
  expect(el.scrollTop).toBe(40);
  wait(HOLD + 250); // it stopped: the wait that began then ends in a turn
  expect(el.scrollTop).toBe(584);
  turn.stop();
});

test("where a held edge can't be told from a lifted one (the iPhone's handles), it turns once per move", () => {
  const el = { scrollTop: 0, scrollHeight: 5000, clientHeight: 600, getBoundingClientRect: () => band } as unknown as HTMLElement;
  const turn = edgeTurn({ scroller: el, extend: () => {}, again: false });
  turn.aim(300, 690);
  wait(HOLD + 250);
  expect(el.scrollTop).toBe(544);
  wait(HOLD + 250);
  expect(el.scrollTop).toBe(544);
  turn.aim(300, 690); // he moves the handle again
  wait(HOLD + 250);
  expect(el.scrollTop).toBe(1088);
  turn.stop();
});

test("the glide's curve is read from the --ease-in-out token", () => {
  const ease = curve("cubic-bezier(0.77, 0, 0.175, 1)");
  expect(ease(0)).toBeCloseTo(0, 3);
  expect(ease(1)).toBeCloseTo(1, 3);
  expect(ease(0.25)).toBeLessThan(0.1); // slow out of the start, fast through the middle
  expect(ease(0.75)).toBeGreaterThan(0.95);
  expect(curve("cubic-bezier(0.25, 0.25, 0.75, 0.75)")(0.3)).toBeCloseTo(0.3, 3); // a straight line stays one
});
