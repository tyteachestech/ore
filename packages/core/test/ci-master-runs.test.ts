import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// F-new-master-runs-cancelled: `cancel-in-progress: false` keeps a running run, but GitHub still keeps only one
// *waiting* run per group and cancels the older one. With one group for all of master, a push that arrived while
// an earlier run was going replaced the run waiting behind it, so most master runs ended "cancelled" with no job run.
test("a master run of the tests or the bench is in a group of its own, so the next push can't cancel it while it waits", () => {
  for (const name of ["test", "bench"]) {
    const yml = readFileSync(join(import.meta.dir, `../../../.github/workflows/${name}.yml`), "utf8");
    const group = /^concurrency:\n  group: (.+)$/m.exec(yml)?.[1] ?? "";
    // A PR's runs share its ref (the next push replaces them); every other run is alone under its own commit.
    expect(group).toBe(`${name}-\${{ github.event_name == 'pull_request' && github.ref || github.sha }}`);
    expect(yml).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}");
  }
});
