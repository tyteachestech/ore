import { expect, test } from "bun:test";
import { Glob } from "bun";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Under the Mac's or iPhone's Reduce Motion the stylesheet stops every transition and animation at once
// (styles.css, `prefers-reduced-motion`), but a scroll the code asks to glide is not one of those: WebKit and
// Chromium animate `behavior: "smooth"` whatever the setting. So each one says so itself (F-new-smooth-scroll).
test("a scroll glides only when Reduce Motion is off", () => {
  const src = join(import.meta.dir, "../src");
  const bare: string[] = [];
  for (const file of new Glob("**/*.{ts,tsx}").scanSync(src))
    readFileSync(join(src, file), "utf8").split("\n").forEach((line, i) => {
      if (/behavior:\s*"smooth"/.test(line) && !/still\(\)\s*\?\s*"auto"\s*:\s*"smooth"/.test(line)) bare.push(`${file}:${i + 1}`);
    });
  expect(bare).toEqual([]);
});
