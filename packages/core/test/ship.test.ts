// `bun run ship`: the merge steps in docs/WORKFLOW.md as one command (retro 2026-11-15: #429 reached master with an
// unnumbered finding). A fake shell plays git and gh.
import { expect, test } from "bun:test";
import { ship, type Run } from "../scripts/ship";

const TESTS = "bun test --parallel=4";

function fake(over: (cmd: string) => { code?: number; out?: string } | undefined = () => undefined) {
  const calls: string[] = [];
  // Whether master holds something the branch lacks, asked in order: false once the list runs out.
  let behind: boolean[] = [];
  const sh: Run = (cmd) => {
    const c = cmd.join(" ");
    calls.push(c);
    const o = over(c);
    if (o) return { code: o.code ?? 0, out: o.out ?? "" };
    if (c === "git branch --show-current") return { code: 0, out: "claude/x" };
    if (c.endsWith("branch --show-current")) return { code: 0, out: "master" };
    if (c.includes("/pulls?head=")) return { code: 0, out: "431" };
    if (c.startsWith("git merge-base --is-ancestor")) return { code: behind.shift() ? 1 : 0, out: "" };
    if (c === "git rev-parse HEAD" || c === "git rev-parse origin/claude/x") return { code: 0, out: "h1" };
    if (c.includes("/check-runs")) return { code: 0, out: "test\tcompleted\tsuccess\ne2e\tcompleted\tskipped" };
    if (c.includes("/h1/status")) return { code: 0, out: "none" };
    if (c.startsWith("gh api repos/{owner}/{repo}/pulls/431 -q .mergeable")) return { code: 0, out: "true" };
    return { code: 0, out: "" };
  };
  return { sh, calls, setBehind: (b: boolean[]) => (behind = b) };
}
/** The PR's checks as they stand each time they're asked for; the last answer repeats. The first ask is whether it is green already. */
const answers = (...outs: string[]) => { let n = 0; return (c: string) => (c.includes("/check-runs") ? { out: outs[Math.min(n++, outs.length - 1)]! } : undefined); };
const RUNNING = "test\tin_progress\t\t1";
const GREEN = "test\tcompleted\tsuccess\t1";
const go = (sh: Run, reviewed = true) => ship({ sh, log: () => {}, reviewed, wait: async () => {}, live: import.meta.dir });

test("merges after green checks, then numbering, the placeholder check and its push, then pulls the live checkout", async () => {
  let numbered = false;
  const f = fake((c) => (c === "bun run ids" ? ((numbered = true), {}) : c === "git status --porcelain" && numbered ? { out: " M docs/reviews/findings.md" } : undefined));
  expect(await go(f.sh)).toBe(431);
  const at = (s: string) => f.calls.findIndex((c) => c.startsWith(s));
  expect(f.calls.findIndex((c) => c.includes("/check-runs"))).toBeLessThan(at("bun run ids"));
  expect(at("bun run ids")).toBeLessThan(at("bun packages/core/scripts/ids.ts --check"));
  expect(at("bun packages/core/scripts/ids.ts --check")).toBeLessThan(f.calls.findLastIndex((c) => c.startsWith("git push")));
  expect(f.calls.findLastIndex((c) => c.startsWith("git push"))).toBeLessThan(at("gh api -X PUT repos/{owner}/{repo}/pulls/431/merge -f merge_method=squash -f sha=h1"));
  expect(f.calls.some((c) => c.includes("pull -q --ff-only"))).toBe(true);
});

test("rows are numbered only once master holds still, so master moving meanwhile never leaves two rows one number (#562)", async () => {
  const f = fake();
  f.setBehind([true, true, true, false]); // it moved, and moved again while the PR was tried on it
  expect(await go(f.sh)).toBe(431);
  expect(f.calls.filter((c) => c === "bun run ids").length).toBe(1);
  expect(f.calls.filter((c) => c === TESTS).length).toBe(2);
  expect(f.calls.indexOf("bun run ids")).toBeGreaterThan(f.calls.lastIndexOf(TESTS));
});

test("a placeholder left after numbering stops it before the numbers are pushed and merged", async () => {
  const f = fake((c) => (c.endsWith("ids.ts --check") ? { code: 1, out: "findings.md: an unnumbered finding" } : undefined));
  await expect(go(f.sh)).rejects.toThrow("placeholder");
  expect(f.calls.findLastIndex((c) => c.startsWith("git push"))).toBeLessThan(f.calls.findIndex((c) => c.endsWith("ids.ts --check")));
  expect(f.calls.some((c) => c.includes("/pulls/431/merge"))).toBe(false);
});

test("refuses without a review, from master, with uncommitted work, or while master is red", async () => {
  await expect(go(fake().sh, false)).rejects.toThrow("/code-review");
  await expect(go(fake((c) => (c === "git branch --show-current" ? { out: "master" } : undefined)).sh)).rejects.toThrow("not master");
  await expect(go(fake((c) => (c === "git status --porcelain" ? { out: " M a.ts" } : undefined)).sh)).rejects.toThrow("Commit");
  const red = fake((c) => (c.includes("/actions/workflows/") ? { out: "https://github.com/x/runs/1" } : undefined));
  await expect(go(red.sh)).rejects.toThrow("red");
  expect(red.calls.some((c) => c.includes("/pulls/431/merge"))).toBe(false);
});

test("refuses while master's last stress bench is red: it runs on master, not on PRs, so the next merge is where a slowdown stops", async () => {
  const red = fake((c) => (c.includes("/workflows/bench.yml/runs") ? { out: "https://github.com/x/runs/2" } : undefined));
  await expect(go(red.sh)).rejects.toThrow("bench");
  expect(red.calls.some((c) => c.includes("/pulls/431/merge"))).toBe(false);
});

test("asks again just before merging: a stress run on master that ends red during the PR's checks stops it", async () => {
  let checked = false;
  const f = fake((c) => {
    if (c.includes("/check-runs")) return (checked = true), undefined;
    if (c.includes("/workflows/bench.yml/runs") && checked) return { out: "https://github.com/x/runs/3" };
  });
  await expect(go(f.sh)).rejects.toThrow("rerun-failed-jobs");
  expect(f.calls.some((c) => c.includes("/pulls/431/merge"))).toBe(false);
});

test("waits for the pushed commit's checks to register, then for all of them to finish, seen twice so a late workflow isn't missed", async () => {
  const f = fake(answers("", "", "", GREEN));
  expect(await go(f.sh)).toBe(431);
  expect(f.calls.filter((c) => c.includes("/check-runs")).length).toBe(5);
});

test("a cancelled run on master is skipped when asking whether master is red", async () => {
  const f = fake();
  await go(f.sh);
  expect(f.calls.find((c) => c.includes("/actions/workflows/"))).toContain('"cancelled"');
});

test("failed checks stop it", async () => {
  const f = fake((c) => (c.includes("/check-runs") ? { out: "test\tcompleted\tsuccess\t1\ne2e (3/16)\tcompleted\tfailure\t2" } : c.includes("/actions/jobs/2") ? { out: "77\t1\tRun bun run e2e" } : undefined));
  await expect(go(f.sh)).rejects.toThrow("checks failed: e2e (3/16)");
  expect(f.calls.some((c) => c.includes("rerun-failed-jobs"))).toBe(false);
});

test("a PR with no checks yet, or a failed one, gets master brought in before they run", async () => {
  for (const before of ["", "test\tcompleted\tfailure\t1"]) {
    const f = fake(answers(before, GREEN));
    f.setBehind([true]);
    expect(await go(f.sh)).toBe(431);
    const merge = f.calls.indexOf("git merge --no-edit origin/master");
    expect(merge).toBeGreaterThan(-1);
    expect(f.calls.findIndex((c) => c.startsWith("git push"))).toBeGreaterThan(merge);
    expect(f.calls).not.toContain(TESTS);
  }
});

test("ship stopped while it waited and run again waits on for the same checks: master is brought in after them, not before", async () => {
  const f = fake(answers(RUNNING, RUNNING, GREEN));
  f.setBehind([true]);
  expect(await go(f.sh)).toBe(431);
  expect(f.calls.indexOf("git merge --no-edit origin/master")).toBeGreaterThan(f.calls.findLastIndex((c) => c.includes("/check-runs")));
  expect(f.calls).toContain(TESTS);
});

test("a green PR keeps its green when master moves: tried on master here, pushed and merged, with no second wait for the checks (#780 went green six times)", async () => {
  let head = "h1";
  const f = fake((c) => {
    if (c === "git merge --no-edit origin/master") return (head = "h2"), {};
    if (c === "git rev-parse HEAD") return { out: head };
  });
  f.setBehind([true]);
  expect(await go(f.sh)).toBe(431);
  expect(f.calls.filter((c) => c.includes("/check-runs")).length).toBe(3); // green, then seen finished twice, all before the mix
  expect(f.calls.findLastIndex((c) => c.includes("/check-runs"))).toBeLessThan(f.calls.indexOf("git merge --no-edit origin/master"));
  const at = (s: string) => f.calls.findIndex((c) => c.startsWith(s));
  expect(at("git merge --no-edit")).toBeLessThan(at("bun run typecheck"));
  expect(at("bun run typecheck")).toBeLessThan(at(TESTS));
  expect(at(TESTS)).toBeLessThan(at("git push"));
  expect(at("git push")).toBeLessThan(at("gh api -X PUT repos/{owner}/{repo}/pulls/431/merge -f merge_method=squash -f sha=h2"));
});

test("a quick workflow that passed before test.yml registered is not a green PR: ship waits for the tests", async () => {
  const image = "image\tcompleted\tsuccess\t9";
  const f = fake(answers(image, `${image}\n${RUNNING}`, `${image}\n${GREEN}`));
  f.setBehind([true]);
  expect(await go(f.sh)).toBe(431);
  expect(f.calls.indexOf("git merge --no-edit origin/master")).toBeLessThan(f.calls.findIndex((c) => c.startsWith("git push")));
  expect(f.calls.filter((c) => c.includes("/check-runs")).length).toBe(4);
});

test("a long output, such as the whole suite's, is not cut off and read as a failure", async () => {
  const { run } = await import("../scripts/ship");
  const r = run(["sh", "-c", "head -c 3000000 /dev/zero | tr '\\0' x"]);
  expect([r.code, r.out.length]).toEqual([0, 3000000]);
});

test("a green PR whose tests fail on the moved master stops before anything is pushed", async () => {
  for (const [over, why] of [
    [{ [TESTS]: "1 fail" }, `\`${TESTS}\` fails`],
    [{ "bun run typecheck": "error TS2345" }, "`bun run typecheck` fails"],
    [{ "git merge --no-edit origin/master": "CONFLICT" }, "doesn't merge in cleanly"],
  ] as const) {
    const f = fake((c) => (c in over ? { code: 1, out: (over as Record<string, string>)[c] } : undefined));
    f.setBehind([true]);
    await expect(go(f.sh)).rejects.toThrow(why);
    expect(f.calls.some((c) => c.startsWith("git push") || c.includes("/pulls/431/merge"))).toBe(false);
  }
});

test("a check that died before any test ran is rerun once; a second death stops it", async () => {
  const died = "test\tcompleted\tsuccess\t1\ne2e (3/16)\tcompleted\tfailure\t2";
  const waiting = "test\tin_progress\t\t1\ne2e (3/16)\tcompleted\tfailure\t2";
  const reruns = (calls: string[]) => calls.filter((c) => c === "gh api -X POST repos/{owner}/{repo}/actions/runs/77/rerun-failed-jobs").length;
  const job = (attempt: () => number, step: string) => (c: string) => (c.includes("/actions/jobs/2") ? { out: `77\t${attempt()}\t${step}` } : undefined);
  // Not rerun until the whole run has ended, and once only while GitHub still lists the old failure.
  const once = answers(RUNNING, waiting, died, died, GREEN), step = job(() => 1, "Run actions/checkout@11d5960");
  const f = fake((c) => once(c) ?? step(c));
  expect(await go(f.sh)).toBe(431);
  expect(reruns(f.calls)).toBe(1);

  const twice = answers(RUNNING, died), again = job(() => (reruns(g.calls) ? 2 : 1), "Set up job");
  const g = fake((c) => twice(c) ?? again(c));
  await expect(go(g.sh)).rejects.toThrow("checks failed: e2e (3/16)");
  expect(reruns(g.calls)).toBe(1);
});

test("a check that never got a machine, where GitHub refuses the rerun, says what to do next, and shipping again after master moved starts the checks over (#913)", async () => {
  const died = "test\tcompleted\tsuccess\t1\nmac\tcompleted\tcancelled\t2";
  const job = (c: string) => (c.includes("/actions/jobs/2") ? { out: "77\t1\tSet up job" } : c.includes("rerun-failed-jobs") ? { code: 1, out: "Resource not accessible by integration (HTTP 403)" } : undefined);
  const refused = fake((c) => answers(died)(c) ?? job(c));
  await expect(go(refused.sh)).rejects.toThrow("Ship again once master has moved");
  expect(refused.calls.some((c) => c.includes("/pulls/431/merge"))).toBe(false);
  const later = answers(died, GREEN), again = fake((c) => later(c) ?? job(c));
  again.setBehind([true]);
  expect(await go(again.sh)).toBe(431);
  expect(again.calls.indexOf("git merge --no-edit origin/master")).toBeLessThan(again.calls.findIndex((c) => c.startsWith("git push")));
});

test("one real failure beside a check that died setting up is a failure: nothing is rerun", async () => {
  const f = fake((c) => {
    if (c.includes("/check-runs")) return { out: "test\tcompleted\tfailure\t1\ne2e (3/16)\tcompleted\tfailure\t2" };
    if (c.includes("/actions/jobs/")) return { out: `77\t1\t${c.includes("/jobs/1") ? "Run bun test" : "Set up job"}` };
  });
  await expect(go(f.sh)).rejects.toThrow("checks failed: test, e2e (3/16)");
  expect(f.calls.some((c) => c.includes("rerun-failed-jobs"))).toBe(false);
});

test("GitHub's no to a merge counts only while master holds something the branch lacks: just after a push it can be out of date", async () => {
  let asked = 0, numbered = false;
  const says = (yes: boolean) => fake((c) => {
    if (c === "bun run ids") return (numbered = true), {};
    if (c === "git status --porcelain" && numbered) return { out: " M docs/reviews/findings.md" };
    if (c.endsWith("/pulls/431 -q .mergeable")) return { out: yes && asked++ ? "true" : "false" };
  });
  expect(await go(says(true).sh)).toBe(431);
  numbered = false;
  const clash = says(false);
  clash.setBehind([false, true]); // master took the numbers in between
  await expect(go(clash.sh)).rejects.toThrow("conflicts with master");
});

test("after pushing the numbers it waits for GitHub to say the PR can merge again, rather than failing on not mergeable (#562)", async () => {
  let numbered = false;
  let asked = 0;
  const f = fake((c) => {
    if (c === "bun run ids") return (numbered = true), {};
    if (c === "git status --porcelain" && numbered) return { out: " M docs/reviews/findings.md" };
    if (c.endsWith("/pulls/431 -q .mergeable")) return { out: asked++ < 2 ? "null" : "true" };
    return undefined;
  });
  expect(await go(f.sh)).toBe(431);
  expect(asked).toBe(3);
  expect(f.calls.findLastIndex((c) => c.endsWith("/pulls/431 -q .mergeable"))).toBeLessThan(f.calls.findIndex((c) => c.includes("/pulls/431/merge")));
});

test("a command's answer is its stdout alone when it works: gh 2.106 writes a hint to stderr on `gh pr view`, which made the PR number NaN (F1239)", async () => {
  const { run } = await import("../scripts/ship");
  expect(run(["sh", "-c", "echo 'hint: use gh event listen' >&2; echo 712"]).out).toBe("712");
  expect(run(["sh", "-c", "echo why >&2; exit 3"])).toEqual({ code: 3, out: "why" });
});

test("a merge GitHub refuses after the rows were numbered takes the numbers back, so the next try numbers them against master as it then is (F885)", async () => {
  let numbered = false, refusedOnce = false;
  const f = fake((c) => {
    if (c === "bun run ids") return (numbered = true), {};
    if (c === "git status --porcelain" && numbered) return (numbered = false), { out: " M docs/reviews/findings.md" };
    if (c.includes("/pulls/431/merge") && !refusedOnce) return (refusedOnce = true), { code: 1, out: "Base branch was modified. Review and try the merge again." };
    return undefined;
  });
  expect(await go(f.sh)).toBe(431);
  const refused = f.calls.findIndex((c) => c.includes("/pulls/431/merge"));
  const revert = f.calls.findIndex((c) => c === "git revert --no-edit HEAD");
  expect(revert).toBeGreaterThan(refused);
  expect(f.calls.slice(revert).findIndex((c) => c.startsWith("git push"))).toBeGreaterThan(0);
  expect(f.calls.filter((c) => c === "bun run ids").length).toBe(2);
  expect(f.calls.filter((c) => c.includes("/pulls/431/merge")).length).toBe(2);
});

test("a merge refused for another reason also takes the numbers back, and says why it stopped (F885)", async () => {
  let numbered = false;
  const f = fake((c) => {
    if (c === "bun run ids") return (numbered = true), {};
    if (c === "git status --porcelain" && numbered) return { out: " M docs/reviews/findings.md" };
    if (c.includes("/pulls/431/merge")) return { code: 1, out: "Pull request is not mergeable" };
    return undefined;
  });
  await expect(go(f.sh)).rejects.toThrow("not mergeable");
  expect(f.calls.some((c) => c === "git revert --no-edit HEAD")).toBe(true);
});

test("waits while a check is still running, and asks GitHub only through `gh api`, the one gh command a cloud thread may run (#881, #898)", async () => {
  const f = fake(answers(RUNNING, RUNNING, RUNNING, GREEN));
  expect(await go(f.sh)).toBe(431);
  expect(f.calls.filter((c) => c.includes("/check-runs")).length).toBe(5);
  expect(f.calls.filter((c) => c.startsWith("gh ") && !c.startsWith("gh api ")).length).toBe(0);
});

test("a red master names the PR already fixing it, or says to claim it, so two threads don't fix the same thing (#785, #787, #788)", async () => {
  const red = (claimed: string) => fake((c) => (c.includes("/workflows/test.yml/runs") ? { out: "https://github.com/x/runs/9" } : c.includes("labels=master-red") ? { out: claimed } : undefined));
  await expect(go(red("#788 Wait for the note to save before reloading").sh)).rejects.toThrow("Already being fixed in #788 Wait for the note");
  await expect(go(red("").sh)).rejects.toThrow("open a draft PR labelled master-red");
});

test("no open PR for the branch stops it before anything is pushed", async () => {
  const f = fake((c) => (c.includes("/pulls?head=") ? { out: "" } : undefined));
  await expect(go(f.sh)).rejects.toThrow("No open PR");
  expect(f.calls.some((c) => c.startsWith("git push"))).toBe(false);
});

test("the PR that fixes a red master, labelled master-red, ships through it: it is what turns master green", async () => {
  const f = fake((c) => (c.includes("/workflows/test.yml/runs") ? { out: "https://github.com/x/runs/9" } : c.includes("labels=master-red") ? { out: "#431 Wait for the note to save" } : undefined));
  expect(await go(f.sh)).toBe(431);
});

test("a failed lookup of who is fixing master says so, rather than reading gh's error as a claimed fix", async () => {
  const f = fake((c) => (c.includes("/workflows/test.yml/runs") ? { out: "https://github.com/x/runs/9" } : c.includes("labels=master-red") ? { code: 1, out: "gh: API rate limit exceeded (HTTP 403)" } : undefined));
  await expect(go(f.sh)).rejects.toThrow("Couldn't look up who is fixing it");
});

test("checks GitHub can't be asked about stop it after three tries instead of waiting forever; a failed commit status stops it too", async () => {
  const broken = fake((c) => (c.includes("/check-runs") ? { code: 1, out: "gh: Bad credentials (HTTP 401)" } : undefined));
  await expect(go(broken.sh)).rejects.toThrow("Couldn't read the checks");
  expect(broken.calls.filter((c) => c.includes("/check-runs")).length).toBe(4);
  const status = fake((c) => (c.includes("/h1/status") ? { out: "failure" } : undefined));
  await expect(go(status.sh)).rejects.toThrow("commit status is failure");
  expect(status.calls.some((c) => c.includes("/pulls/431/merge"))).toBe(false);
});
