import { describe, expect, test } from "bun:test";
import { marginPlace, popupPlace } from "../src/popup-place";

const line = (top: number, left = 100, width = 500) => ({ top, bottom: top + 24, left, width });
const view = { top: 0, bottom: 800 };

describe("highlight popup place (D112)", () => {
  test("a downward drag opens it under the last line, at the pointer", () => {
    expect(popupPlace(line(300), line(356), view, 80, { x: 420, y: 368 })).toEqual({ y: 394, x: 420, below: true });
  });
  test("an upward drag opens it above the first line", () => {
    expect(popupPlace(line(300), line(356), view, 80, { x: 160, y: 312, up: true })).toEqual({ y: 286, x: 160, below: false });
  });
  test("no room under the passage: above it, never over it", () => {
    const at = popupPlace(line(640), line(720), view, 80, { x: 300, y: 732 });
    expect(at.below).toBe(false);
    expect(at.y).toBe(626);
  });
  test("an upward drag at the top of the view: under it", () => {
    expect(popupPlace(line(20), line(76), view, 80, { up: true }).below).toBe(true);
  });
  test("a passage taller than the view: just under the pointer", () => {
    expect(popupPlace(line(-200), line(900), view, 80, { x: 300, y: 400 })).toEqual({ y: 414, x: 300, below: true });
  });
  test("a passage taller than the view with no pointer: in view, at its foot", () => {
    expect(popupPlace(line(40), line(1500), view, 80, {})).toEqual({ y: 706, x: 350, below: true });
  });
  test("no room on either side of a short passage: under it, never over it", () => {
    const low = { top: 100, bottom: 290 };
    for (const aim of [{ x: 300, y: 200 }, { up: true }, {}]) expect(popupPlace(line(180), line(180), low, 80, aim)).toMatchObject({ y: 218, below: true });
  });
  test("a tall passage with the pointer scrolled off, or a view lower than the popup: never above the view", () => {
    expect(popupPlace(line(-200), line(900), view, 80, { x: 300, y: -300 }).y).toBe(0);
    expect(popupPlace(line(-200), line(900), { top: 100, bottom: 160 }, 80, { x: 300, y: 130 }).y).toBe(100);
  });
  test("a passage that nearly fills the view: in view over it, never past the foot", () => {
    const at = { top: 52, bottom: 700 };
    expect(popupPlace(line(192), line(662), at, 120, {})).toMatchObject({ y: 566, below: true });
    expect(popupPlace(line(150), line(600), at, 120, { x: 300, y: 300 })).toMatchObject({ y: 314, below: true });
  });
  test("no pointer (keyboard, margin mark): centred under the last line", () => {
    expect(popupPlace(line(300), line(356, 100, 200), view, 80)).toEqual({ y: 394, x: 200, below: true });
  });
});


test("a highlight editor uses a clear margin beside the selected line, never an occupied one", () => {
  const gap = { top: 284, bottom: 716, left: 910, right: 1270 };
  const popup = { width: 360, height: 80 };
  const at = marginPlace(line(500), gap, popup)!;
  expect(at.left - popup.width / 2).toBeGreaterThanOrEqual(gap.left);
  expect(at.left + popup.width / 2).toBeLessThanOrEqual(gap.right);
  expect(at.top + at.pointer).toBe(512);
  const edge = marginPlace(line(680), gap, popup)!;
  expect(edge.top + popup.height).toBeLessThanOrEqual(gap.bottom);
  expect(edge.top + edge.pointer).toBe(692);
  expect(marginPlace(line(500), gap, { width: 440, height: 140 })).toBeNull();
  expect(marginPlace(line(200), gap, popup)).toBeNull();
  expect(marginPlace(line(500), { ...gap, top: 492, bottom: 558 }, popup)).toBeNull();
});
