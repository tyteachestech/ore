import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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

// 30 of 45 merges put on master the code their PR's checks had just passed on (to 2026-12-26), and each ran every
// journey a second time, on half of the machines the open PRs were waiting for.
test("the journeys are skipped on master only for code its PR passed on, and run whenever that is not certain", () => {
  const script = join(import.meta.dir, "../../../.github/scripts/already-passed.sh");
  const dir = mkdtempSync(join(tmpdir(), "ore-passed-"));
  const git = (cwd: string, ...args: string[]) => {
    const r = Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd });
    if (r.exitCode) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout.toString().trim();
  };
  const pr = join(dir, "pr"), master = join(dir, "master"), bin = join(dir, "bin");
  const commit = (at: string, files: Record<string, string>) => {
    for (const [f, text] of Object.entries(files)) writeFileSync(join(at, f), text);
    git(at, "add", "-A");
    git(at, "commit", "-qm", "x");
    return git(at, "rev-parse", "HEAD");
  };
  try {
    for (const at of [pr, master]) {
      mkdirSync(at);
      git(at, "init", "-q");
    }
    mkdirSync(bin);
    git(pr, "config", "uploadpack.allowAnySHA1InWant", "true");
    git(master, "remote", "add", "origin", `file://${pr}`);
    const named = ["F", "new-slow-list"].join("-"); // whole, `bun run ids` would take it for a row still to number
    const code = { "a.ts": `// ${named}\nlist();\n`, "b.ts": "one(); // F12\n", "NOTES.md": `${named}\n` };
    const passed = commit(pr, code), numbered = commit(pr, { "a.ts": "numbered" });
    // `gh api <address> …`, answering as GitHub does after its --jq; "fail" is a question it does not answer.
    const says = (files: Record<string, string>, { head = passed, ran = passed }: { head?: string; ran?: string } = {}) => {
      const merged = commit(master, { ...code, ...files, "NOTES.md": `F2400 ${Bun.nanoseconds()}\n` });
      writeFileSync(join(bin, "gh"), `#!/usr/bin/env bash
case "$2" in
  */commits/${merged}/pulls) ${head === "fail" ? "exit 1" : `echo "${head}"`} ;;
  */commits/${numbered}) echo ${passed} ;;
  */runs\\?head_sha=${ran}\\&event=pull_request) echo true ;;
  */runs\\?*) ${ran === "fail" ? "exit 1" : "echo false"} ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
      return Bun.spawnSync([script, "owner/repo"], { cwd: master, env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } }).stdout.toString().trim();
    };
    expect(says({})).toBe("yes"); // only docs differ
    const numbers = { "a.ts": "// F2400\nlist();\n" };
    expect(says(numbers, { head: numbered })).toBe("yes"); // the numbers, pushed as it merged: the run before them passed
    expect(says({ ...numbers, "b.ts": "two(); // F12\n" })).toBe("no"); // master had moved
    expect(says({ ...numbers, "b.ts": "one(); // F13\n" })).toBe("no"); // another number is a change
    expect(says({ "a.ts": "// F2400\n", "b.ts": "one(); // F12\nlist();\n" })).toBe("no"); // a line gone to another file
    expect(says({ "c.ts": "" })).toBe("no"); // a new file, though empty
    git(master, "rm", "-q", "c.ts");
    expect(says({}, { ran: "none" })).toBe("no"); // merged without its checks
    expect(says({}, { head: "" })).toBe("no"); // pushed straight to master
    expect(says({}, { head: "fail" })).toBe("no");
    expect(says({}, { ran: "fail" })).toBe("no");
  } finally {
    rmSync(dir, { recursive: true });
  }
});
