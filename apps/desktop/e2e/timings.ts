// Rewrites e2e/timings.json from master's last green CI runs: each file's median seconds over their `timings:` lines.
// `bun apps/desktop/e2e/timings.ts` (needs `gh`, signed in). Run it once master has run a split or a new file, or when
// the parts' times in a run spread more than a minute: stale numbers left the slowest part 2.8 min behind the fastest
// (2026-12-25), the whole gap between a push's checks and the 8 min bar.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const RUNS = 6;
const gh = (path: string) => {
  const out = Bun.spawnSync(["gh", "api", path]);
  if (out.exitCode !== 0) throw new Error(`gh api ${path}: ${out.stderr.toString()}`);
  return out.stdout.toString();
};
const runs = JSON.parse(gh(`repos/tyteachestech/ore/actions/workflows/test.yml/runs?branch=master&status=success&per_page=${RUNS}`)).workflow_runs as { id: number }[];
const seen: Record<string, number[]> = {};
let set = "", used = 0;
for (const run of runs) {
  const times: [string, number][] = [];
  const jobs = JSON.parse(gh(`repos/tyteachestech/ore/actions/runs/${run.id}/jobs?per_page=100`)).jobs as { id: number; name: string }[];
  for (const job of jobs.filter((j) => j.name.startsWith("e2e"))) {
    // One line from each of the job's lanes.
    for (const line of gh(`repos/tyteachestech/ore/actions/jobs/${job.id}/logs`).split("\n").filter((l) => l.includes("timings: {")))
      times.push(...Object.entries(JSON.parse(line.slice(line.indexOf("{"))) as Record<string, number>));
  }
  // Only runs of the same files as the newest: one from before a split has the whole file's time under the name that
  // now holds a part of it.
  const files = times.map(([f]) => f).sort().join();
  if (files !== (set ||= files)) continue;
  used++;
  for (const [file, s] of times) (seen[file] ??= []).push(s);
}
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
// A file master hasn't run yet (a split not merged) keeps the number it has, or 6 s a journey, as the harness guesses;
// one no longer there goes.
const was: Record<string, number> = JSON.parse(readFileSync(join(import.meta.dir, "timings.json"), "utf8"));
const files = readdirSync(join(import.meta.dir, "journeys")).filter((f) => f.endsWith(".ts")).map((f) => f.slice(0, -3)).sort();
const guess = (f: string) => 6 * readFileSync(join(import.meta.dir, "journeys", `${f}.ts`), "utf8").split(/^journey\(/m).slice(1).length;
const timings = Object.fromEntries(files.map((f) => [f, seen[f] ? median(seen[f]) : was[f] ?? guess(f)]));
writeFileSync(join(import.meta.dir, "timings.json"), `{\n${Object.entries(timings).map(([f, s]) => `${JSON.stringify(f)}: ${s}`).join(",\n")}\n}\n`);
console.log(`${Object.keys(timings).length} files from ${used} of ${runs.length} runs`);
