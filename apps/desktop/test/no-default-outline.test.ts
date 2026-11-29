// No thin outline by default (D-new-no-default-outline, Tyler 2026-11-28): a shape comes from its fill, its space
// or a lip, and a floating layer from its shadow (D-new-float-by-shadow).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const retro = read("retro.css");

// The 1px edges still in the stylesheets. Many do a job (a pane's edge, a table, a field); the rest are being
// taken out screen by screen. Taking one out lowers this number; a new one needs a job and a word in the PR.
const EDGES = 129;

test("the count of 1px edges only falls", () => {
  const n = (read("styles.css") + retro).match(/border(-[a-z]+)?:\s*1px solid/g)?.length ?? 0;
  expect(n).toBeLessThanOrEqual(EDGES);
});

test("a floating layer has a shadow and no ring", () => {
  const float = [...retro.matchAll(/--float:\s*([^;]+);/g)].at(-1)?.[1] ?? "";
  expect(float).not.toMatch(/0 0 0 1px/);
  expect(retro).toMatch(/:is\(\.popover, \.panel[^)]*\) \{ border: 0; \}/);
});

test("a button that does something is a key, not an outline", () => {
  const key = retro.match(/:is\(\.warm-start[^{]*\{([^}]*)\}/)?.[1] ?? "";
  expect(key).toMatch(/border: 0/);
  expect(key).toMatch(/box-shadow: 0 3px 0 var\(--key-lip\)/);
});
