// Which journeys run app code no other journey runs (Tyler, 2026-12-06: "how do we know all the journeys are
// necessary?"). Reads the folder an `ORE_E2E_COVERAGE=<folder> bun run e2e` filled, one file per journey that passed,
// and splits the app's code into blocks: the stretches every journey either ran whole or not at all.
//   bun apps/desktop/e2e/overlap.ts <folder>            the summary, and the journeys that add no block
//   bun apps/desktop/e2e/overlap.ts <folder> --tsv      every journey: file, ms, blocks, blocks only it runs, the one journey that runs all of its blocks
// Code run is not code checked: a journey whose blocks others run can still be the only one to look at what they do
// (the audit, docs/reviews/2026-12-06-e2e-audit.md). Take a journey off on what it checks, with this as the lead.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Ran = { name: string; file: string; ms: number; ran: Record<string, [number, number][]> };

const dir = process.argv[2];
if (!dir) throw new Error("usage: bun apps/desktop/e2e/overlap.ts <the ORE_E2E_COVERAGE folder> [--tsv]");
const all: Ran[] = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));

// Each module's block edges: wherever any journey's run starts or stops.
const edges = new Map<string, number[]>();
for (const j of all) for (const [m, list] of Object.entries(j.ran)) {
  const e = edges.get(m) ?? [];
  for (const [s, t] of list) e.push(s, t);
  edges.set(m, e);
}
const base = new Map<string, { at: number[]; from: number }>();
let blocks = 0;
for (const [m, e] of edges) {
  const at = [...new Set(e)].sort((a, b) => a - b);
  base.set(m, { at, from: blocks });
  blocks += at.length - 1;
}
const words = Math.ceil(blocks / 32);
const find = (at: number[], x: number) => { let lo = 0, hi = at.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (at[mid]! < x) lo = mid + 1; else hi = mid; } return lo; };
const sets = all.map((j) => {
  const bits = new Uint32Array(words);
  for (const [m, list] of Object.entries(j.ran)) {
    const { at, from } = base.get(m)!;
    for (const [s, t] of list) for (let b = from + find(at, s), end = from + find(at, t); b < end; b++) bits[b >>> 5]! |= 1 << (b & 31);
  }
  return bits;
});
const pop = (x: number) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0xf0f0f0f) * 0x1010101) >>> 24; };
const size = sets.map((a) => a.reduce((n, w) => n + pop(w), 0));

// Blocks only one journey runs.
const once = new Uint32Array(words), twice = new Uint32Array(words);
for (const a of sets) for (let w = 0; w < words; w++) { twice[w]! |= once[w]! & a[w]!; once[w]! |= a[w]!; }
const only = sets.map((a) => a.reduce((n, x, w) => n + pop(x & ~twice[w]!), 0));

// The one other journey that runs every block this one runs, if any (the shortest such).
const within = sets.map((a, i) => {
  let best = -1;
  for (let k = 0; k < sets.length; k++) {
    if (k === i || size[k]! < size[i]!) continue;
    const b = sets[k]!;
    let w = 0;
    while (w < words && !(a[w]! & ~b[w]!)) w++;
    if (w === words && (best < 0 || all[k]!.ms < all[best]!.ms)) best = k;
  }
  return best;
});

// The fewest journeys (greedily) that between them run every block: the rest add none.
const left = new Uint32Array(words);
for (const a of sets) for (let w = 0; w < words; w++) left[w]! |= a[w]!;
const kept = new Set<number>();
for (;;) {
  let best = -1, gain = 0;
  sets.forEach((a, i) => { if (kept.has(i)) return; let g = 0; for (let w = 0; w < words; w++) g += pop(a[w]! & left[w]!); if (g > gain) (gain = g), (best = i); });
  if (best < 0) break;
  kept.add(best);
  for (let w = 0; w < words; w++) left[w]! &= ~sets[best]![w]!;
}

const min = (ms: number) => `${(ms / 60000).toFixed(1)} min`;
if (process.argv.includes("--tsv")) {
  console.log(["file", "journey", "ms", "blocks", "only it", "all its blocks also in", "adds none"].join("\t"));
  all.forEach((j, i) => console.log([j.file, j.name, j.ms, size[i], only[i], within[i]! >= 0 ? all[within[i]!]!.name : "", kept.has(i) ? "" : "yes"].join("\t")));
} else {
  const none = all.filter((_, i) => !kept.has(i));
  console.log(`${all.length} journeys, ${blocks} blocks of app code between them, ${min(all.reduce((n, j) => n + j.ms, 0))}`);
  console.log(`${only.filter((n) => n === 0).length} run no block that no other journey runs`);
  console.log(`${within.filter((k) => k >= 0).length} run only blocks one other journey runs too`);
  console.log(`${kept.size} between them run every block; the other ${none.length} (${min(none.reduce((n, j) => n + j.ms, 0))}) add none:`);
  for (const j of none.sort((a, b) => a.file.localeCompare(b.file) || b.ms - a.ms)) console.log(`  ${j.file}\t${j.name}`);
}
