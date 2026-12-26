import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

// F1400: `cancel-in-progress: false` keeps a running run, but GitHub still keeps only one
// *waiting* run per group and cancels the older one. With one group for all of master, a push that arrived while
// an earlier run was going replaced the run waiting behind it, so most master runs ended "cancelled" with no job run.
test("a master run of the tests or the bench is in a group of its own, so the next push can't cancel it while it waits", () => {
  for (const name of ["test", "bench"]) {
    const yml = readFileSync(join(import.meta.dir, `../../../.github/workflows/${name}.yml`), "utf8");
    const group = /^concurrency:\n  group: (.+)$/m.exec(yml)?.[1] ?? "";
    // A PR's runs share its number (the next push replaces them); every other run is alone under its own commit.
    expect(group).toBe(`${name}-\${{ github.event.pull_request.number || github.sha }}`);
    expect(yml).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}");
  }
});

// 18 of 63 merged PRs left their last run going, up to 19 machines each, with other PRs waiting in line (2026-12-25).
test("a PR that closes cancels its run still going, with one that runs nothing", () => {
  for (const name of ["test", "bench", "release"]) {
    const yml = parse(readFileSync(join(import.meta.dir, `../../../.github/workflows/${name}.yml`), "utf8")) as {
      on: { pull_request: { types: string[] } }; concurrency: { group: string }; jobs: Record<string, { if?: string; needs?: string }>;
    };
    expect(yml.on.pull_request.types).toContain("closed");
    // By number: once merged, `github.ref` is the branch it merged into, another group.
    expect(yml.concurrency.group).toStartWith(`${name}-\${{ github.event.pull_request.number || `);
    for (const [job, { if: when, needs }] of Object.entries(yml.jobs)) if (!needs) expect(`${job}: ${when}`).toMatch(/event\.action != 'closed'|event_name != 'pull_request'/);
  }
});
