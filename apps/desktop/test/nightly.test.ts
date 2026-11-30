import { expect, test } from "bun:test";
import { PNG } from "pngjs";
import { centre, compare } from "../scripts/nightly";

const png = (w: number, h: number, paint: (x: number, y: number) => number) => {
  const p = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.data.set([paint(x, y), 0, 0, 255], (y * w + x) * 4);
  return PNG.sync.write(p);
};

test("nightly: two pictures of one screen differ by the share of pixels that changed", () => {
  const a = png(20, 10, () => 0);
  expect(compare(a, png(20, 10, () => 0))).toEqual({ pct: 0, diff: undefined });
  const half = compare(a, png(20, 10, (x) => (x < 10 ? 255 : 0)));
  expect(half.pct).toBe(50);
  expect(PNG.sync.read(half.diff!).width).toBe(20);
  expect(compare(a, png(20, 11, () => 0)).pct).toBe(100); // another size is another screen
});

test("nightly: a label in the Simulator's tree gives the middle of its element", () => {
  const tree = `    Other, 0x1, {{0.0, 0.0}, {402.0, 874.0}}, label: 'Ore'
      Button, 0x2, {{16.0, 59.0}, {44.0, 44.0}}, label: 'Open menu'
      StaticText, 0x3, {{70.0, 60.0}, {0.0, 0.0}}, label: 'Sources'
      Button, 0x4, {{8.0, 200.0}, {300.0, 44.0}}, label: 'Sources'`;
  expect(centre(tree, "Open menu")).toEqual([38, 81]);
  expect(centre(tree, "Sources")).toEqual([158, 222]); // the one with a size
  expect(centre(tree, "Archive")).toBeNull();
});
