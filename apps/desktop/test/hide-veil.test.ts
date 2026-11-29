import { expect, test } from "bun:test";
import { veilFrom, veilReach } from "../src/HideVeil";

test("the blur starts at the middle of the eye, measured from the source's corner", () => {
  expect(veilFrom({ left: 216, top: 38, width: 684, height: 762 }, { left: 768, top: 8, width: 26, height: 24 })).toEqual({ x: 565, y: -18 });
});

test("with no eye (the iPhone) it starts at the source's top right corner", () => {
  expect(veilFrom({ left: 0, top: 50, width: 390, height: 700 }, null)).toEqual({ x: 390, y: 0 });
});

test("the circle reaches past the farthest corner, as far as the mask's soft edge", () => {
  // From the eye at the top right, the farthest corner is the bottom left.
  expect(veilReach({ left: 0, top: 0, width: 600, height: 800 }, { x: 600, y: 0 })).toBe(1180);
  // From inside the box, still the farthest corner.
  expect(veilReach({ left: 0, top: 0, width: 300, height: 400 }, { x: 0, y: 400 })).toBe(590);
});
