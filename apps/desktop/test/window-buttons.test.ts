import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(import.meta.dir, "..", path), "utf8");

// The window's own buttons are macOS's, so no journey sees them. Measured on macOS 27.3 (2026-12-27): each is 14pt
// wide, 23pt from the next, and the position's `y` puts their middle 2pt above it. Left to macOS they sat 1pt inside
// the main panel's corner (8px in, D448) and 3pt above the sidebar button beside them.
test("the window's buttons stand clear of the main panel's corner, level with the sidebar button after them", () => {
  const { x, y } = JSON.parse(read("src-tauri/tauri.conf.json")).app.windows[0].trafficLightPosition ?? { x: 9, y: 18 };
  const css = read("src/styles.css");
  const bar = Number(/--bar: (\d+)px/.exec(css)?.[1] ?? 7);
  const toggle = /\.side-toggle \{\s*position: fixed; top: var\(--bar\); left: (\d+)px;[^}]*?height: (\d+)px/.exec(css)!;
  const middle = y - 2, panel = 8;
  expect({ left: x - panel >= 9, top: middle - 7 - panel >= 9 }).toEqual({ left: true, top: true });
  expect(middle).toBe(bar + Number(toggle[2]) / 2);
  expect(Number(toggle[1]) - (x + 2 * 23 + 14)).toBeGreaterThanOrEqual(8);
});
