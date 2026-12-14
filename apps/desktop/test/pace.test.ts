import { afterAll, afterEach, expect, jest, test } from "bun:test";

// F737: a long book mounted 16 slices a pass, passes back to back; the paint waited for the run to stop, so its first
// scroll caught on frames of 100 to 250 ms. Now one pass a frame, sized by how long a slice took.
const frames: (() => void)[] = [];
const was = { raf: globalThis.requestAnimationFrame, caf: globalThis.cancelAnimationFrame };
Object.assign(globalThis, {
  requestAnimationFrame: (f: () => void) => frames.push(f),
  cancelAnimationFrame: (i: number) => void (frames[i - 1] = () => {}),
});
afterAll(() => Object.assign(globalThis, { requestAnimationFrame: was.raf, cancelAnimationFrame: was.caf }));
afterEach(() => void jest.useRealTimers()); // a failed check must not leave the clock stopped for the files after
const { afterPaint, slicesFor } = await import("../src/pace");

test("pace (F737): as many slices as fit in a frame by the last one's time, never none", () => {
  expect(slicesFor(2)).toBe(4);
  expect(slicesFor(10)).toBe(1);
  expect(slicesFor(0)).toBe(80);
  expect(slicesFor(Number.NaN)).toBe(1);
});

test("pace (F737): the next pass waits for a frame to be drawn, and still runs when no frame comes (a hidden window)", () => {
  // On a clock the test moves: slept in real time, a 5 ms nap that ran 25 ms over on a busy machine met the late timer.
  jest.useFakeTimers();
  const wait = (ms: number) => void jest.advanceTimersByTime(ms);
  frames.length = 0;
  let ran = 0;
  afterPaint(() => ran++, 30);
  wait(5);
  expect(ran).toBe(0); // not straight after the last pass: the page draws first
  frames.shift()!();
  wait(5);
  expect(ran).toBe(1);
  wait(40);
  expect(ran).toBe(1); // the late timer is gone once the frame came
  afterPaint(() => ran++, 20); // no frame drawn
  wait(40);
  expect(ran).toBe(2);
  const stop = afterPaint(() => ran++, 10);
  stop();
  wait(30);
  expect(ran).toBe(2);
});
