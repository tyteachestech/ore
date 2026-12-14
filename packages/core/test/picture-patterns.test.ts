import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { figureSrcs } from "../src/figure.ts";
import { wordCount } from "../src/ingest/check.ts";
import { absolutize } from "../src/ingest/links.ts";
import { hasText } from "../src/ingest/page.ts";

// "![" that opens no picture (a factorial before a bracket, `if (![…` in code) followed by text full of backslashes
// (TeX, escaped Markdown). Read as "an escaped character or any character", each backslash could be taken two ways,
// so the pattern tried every combination, gave up after half a second and found no picture after it (F-new-picture-backslashes).
const MATH = "The count is n![" + "\\alpha ".repeat(40) + "and so on\n\n";
const PICTURE = "![A \\[boxed\\] picture](assets/a.png)\n";

test("a picture after an unclosed ![ and many backslashes is still found, at once", () => {
  const t = performance.now();
  expect(figureSrcs(MATH + PICTURE)).toEqual(["assets/a.png"]);
  expect(wordCount(MATH)).toBeGreaterThan(40);
  expect(hasText(MATH.repeat(3))).toBe(true);
  expect(absolutize(MATH + PICTURE, "https://example.org/a/")).toContain("](https://example.org/a/assets/a.png)");
  expect(performance.now() - t).toBeLessThan(200);
});

test("no pattern in the code reads a picture's description as an escape or any character", () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "node_modules" ? [] : files(join(dir, e.name))) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
  const root = join(import.meta.dir, "../../..");
  // `\\.|[^\]…]` is safe only when the class leaves the backslash out: `[^\]\\…]`.
  const slow = [join(root, "packages/core/src"), join(root, "packages/cli/src"), join(root, "apps/desktop/src")].flatMap(files).filter((f) => /\\\\\.\|\[\^\\\](?!\\\\)/.test(readFileSync(f, "utf8")));
  expect(slow.map((f) => f.slice(root.length + 1))).toEqual([]);
});
