import { expect, test } from "bun:test";
import { PNG } from "pngjs";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { centre, compare, freshWebState, startMacSession } from "../scripts/nightly";

test("nightly: the Mac driver requests Home even when Quick quiz comes first (F1327)", async () => {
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

test("a lost startup probe cannot consume the launch budget and later steps keep their full timeout (F1330)", async () => {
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
      Button, 0x2, {{240.0, 786.0}, {76.0, 46.0}}, label: 'Skills'
      StaticText, 0x3, {{70.0, 60.0}, {0.0, 0.0}}, label: 'Sources'
      Button, 0x4, {{162.0, 786.0}, {76.0, 46.0}}, label: 'Sources'`;
  expect(centre(tree, "Skills")).toEqual([278, 809]);
  expect(centre(tree, "Sources")).toEqual([200, 809]); // the one with a size
  expect(centre(tree, "Archive")).toBeNull();
});

test("each Ore Nightly launch starts on Home, not on the page a failed run left open", () => {
  // A speed walk that failed on a skill page left `ore.view` on that skill in Ore Nightly's WebKit storage, so every
  // later launch reopened the skill and the speed check waited for Home until it gave up: two promotes failed.
  const home = mkdtempSync(join(tmpdir(), "ore-nightly-home-"));
  const nightly = join(home, "Library/WebKit/com.tylerpoelking.ore.nightly/WebsiteData/LocalStorage");
  const everyday = join(home, "Library/WebKit/com.tylerpoelking.ore/WebsiteData/LocalStorage");
  for (const dir of [nightly, everyday]) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "localstorage.sqlite3"), "ore.view = learning");
  }
  freshWebState(home);
  expect(existsSync(join(home, "Library/WebKit/com.tylerpoelking.ore.nightly"))).toBe(false);
  expect(existsSync(join(everyday, "localstorage.sqlite3"))).toBe(true);
  freshWebState(home);
});
