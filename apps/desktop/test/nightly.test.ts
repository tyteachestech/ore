import { expect, test } from "bun:test";
import { PNG } from "pngjs";
import { centre, compare, startMacSession } from "../scripts/nightly";

test("nightly: the Mac driver requests Home even when Quick quiz comes first (F-new-nightly-window)", async () => {
  // The plugin takes the first window in its unordered list when no label is requested.
  let request: unknown;
  await startMacSession(async (method, path, body) => {
    if (method === "POST" && path === "/session") request = body;
    return { sessionId: "test" };
  });
  expect(request).toMatchObject({
    capabilities: { alwaysMatch: { "wdio:tauriServiceOptions": { windowLabel: "main" } } },
  });
});

test("a lost startup probe cannot consume the launch budget and later steps keep their full timeout (F-new-ux-probe)", async () => {
  const timeouts: unknown[] = [];
  const session = await startMacSession(async (_method, path, body) => {
    if (path === "/session") return { sessionId: "test" };
    if (path === "/session/test/timeouts") timeouts.push(body);
  });
  expect(timeouts).toEqual([{ script: 250 }]);
  await session.useStepTimeout();
  expect(timeouts).toEqual([{ script: 250 }, { script: 5000 }]);
});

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
