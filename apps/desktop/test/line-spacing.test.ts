import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// F-new-mac-line-spacing: Settings › Line spacing sets `--leading-step` on the page, but retro.css (loaded last) gave the
// Mac Reader's `.doc` a fixed line height, so tight, normal and loose all read the same. The iPhone's `.phone .doc` had it.
test("Line spacing moves the Mac Reader's lines", () => {
  const css = ["styles.css", "retro.css"].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")).join("\n");
  const heights = [...css.matchAll(/^\.doc \{[^}]*line-height: ([^;]+);/gm)].map((m) => m[1]!);
  expect(heights.at(-1)).toContain("var(--leading-step");
});
