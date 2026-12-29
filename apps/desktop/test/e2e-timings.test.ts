import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// CI shares the journey files out among its parts by e2e/timings.json. A file missing from it was guessed at 6 s a
// journey, and numbers left months stale put the slowest part 2.8 min behind the fastest (2026-12-25).
test("every file of journeys has its seconds in e2e/timings.json, and nothing else does (`bun apps/desktop/e2e/timings.ts`)", () => {
  const e2e = join(import.meta.dir, "..", "e2e");
  const files = readdirSync(join(e2e, "journeys")).filter((f) => f.endsWith(".ts")).map((f) => f.slice(0, -3)).sort();
  const timed = Object.keys(JSON.parse(readFileSync(join(e2e, "timings.json"), "utf8"))).sort();
  expect(timed).toEqual(files);
});
