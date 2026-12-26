import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parse } from "yaml";

// F1400: `cancel-in-progress: false` keeps a running run, but GitHub still keeps only one *waiting* run per group and
// cancels the older one. The bench measures each merge, so its master runs are each alone in a group. The tests' share
// one on purpose since 2026-12-26: the newest merge holds the code of those it replaces, and a run once going finishes.
test("a master run of the bench is in a group of its own; the tests' share one, where only a waiting run gives way to a newer", () => {
  const read = (name: string) => parse(readFileSync(join(import.meta.dir, `../../../.github/workflows/${name}.yml`), "utf8")).concurrency;
  const whenPr = "${{ github.event_name == 'pull_request' }}";
  // A PR's runs share its number: the next push replaces them.
  expect(read("bench")).toEqual({ group: "bench-${{ github.event.pull_request.number || github.sha }}", "cancel-in-progress": whenPr });
  // A run started again by hand is alone, so an old one can't take the newest's place in line, and so is a PR's without
  // its number, so it never cancels master's (GitHub's docs say an event can come without it).
  expect(read("test")).toEqual({ group: "test-${{ github.event.pull_request.number || ((github.event_name == 'pull_request' || github.run_attempt > 1) && github.run_id) || 'master' }}", "cancel-in-progress": whenPr });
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

// Master ran every journey again on the code its PR had just passed on (7 of 22 merges to 2026-12-26). A part leaves a
// mark named for its code, and master skips the part only on that mark, so the id must tell any two codes apart.
test("a PR's code has the id of the commit its merge makes, and any other change to the code has another", () => {
  const repo = mkdtempSync(join(tmpdir(), "ore-code-id-"));
  const root = join(import.meta.dir, "../../..");
  const sh = (...cmd: string[]) => {
    const r = Bun.spawnSync(cmd, { cwd: repo });
    if (r.exitCode) throw new Error(`${cmd.join(" ")}: ${r.stderr}`);
    return r.stdout.toString().trim();
  };
  const commit = (files: Record<string, string>) => {
    for (const [f, text] of Object.entries(files)) {
      mkdirSync(dirname(join(repo, f)), { recursive: true });
      writeFileSync(join(repo, f), text);
    }
    sh("git", "add", "-A");
    sh("git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x", "--allow-empty");
  };
  const id = () => sh(join(root, ".github/scripts/code-id.sh"));
  try {
    sh("git", "init", "-q");
    const row = ["F", "new-slow-list"].join("-"); // whole, `bun run ids` would take it for a row of ours still to number
    commit({
      "packages/core/scripts/ids.ts": readFileSync(join(root, "packages/core/scripts/ids.ts"), "utf8"),
      "docs/reviews/findings.md": `| F12 | x |\n| ${row} | x |\n`, "docs/DECISIONS.md": "- D1. x\n",
      "a.ts": `list(); // ${row}\n`, "b.ts": "one(); // F12\n",
    });
    const before = id();
    // As the PR's run does, and `ship` after it.
    sh("bun", "packages/core/scripts/ids.ts");
    sh("git", "add", "-u");
    const pr = id();
    expect(pr).not.toBe(before);
    commit({ "docs/more.md": "docs may differ" });
    expect(readFileSync(join(repo, "a.ts"), "utf8")).toBe("list(); // F13\n");
    expect(id()).toBe(pr);
    const other = (what: string, files: Record<string, string>) => {
      commit(files);
      expect(`${what}: ${id() !== pr}`).toBe(`${what}: true`);
      sh("git", "reset", "-q", "--hard", "HEAD^");
    };
    other("a line", { "b.ts": "two(); // F12\n" });
    other("another number", { "b.ts": "one(); // F14\n" });
    other("the last newline", { "b.ts": "one(); // F12" });
    other("an empty new file", { "c.ts": "" });
    other("a line gone to another file", { "a.ts": "", "b.ts": "one(); // F12\nlist(); // F13\n" });
    expect(id()).toBe(pr);
  } finally {
    rmSync(repo, { recursive: true });
  }
});

test("a journey part leaves its mark last, only on a PR and only if it ran; master skips a part on that part's mark alone", () => {
  const { jobs } = parse(readFileSync(join(import.meta.dir, "../../../.github/workflows/test.yml"), "utf8"));
  const steps = jobs.e2e.steps as { id?: string; if?: string; run?: string; with?: { name?: string } }[];
  const mark = steps.at(-1)!;
  expect(mark).toMatchObject({ if: "steps.code.outputs.id", with: { name: "journeys-${{ steps.code.outputs.id }}-${{ matrix.shard }}" } });
  expect(steps.find((s) => s.id === "code")!.if).toBe("github.event_name == 'pull_request' && steps.scope.outputs.skip != 'true'");
  expect(steps.find((s) => s.id === "scope")!.run).toContain("name=journeys-$id-${{ matrix.shard }}");
});
