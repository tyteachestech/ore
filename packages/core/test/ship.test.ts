// `bun run ship`: the merge steps in docs/WORKFLOW.md as one command (retro 2026-11-15: #429 reached master with an
// unnumbered finding). A fake shell plays git and gh.
import { expect, test } from "bun:test";
import { ship, type Run } from "../scripts/ship";

function fake(over: (cmd: string) => { code?: number; out?: string } | undefined = () => undefined) {
  const calls: string[] = [];
  let masters = ["m1"];
  const sh: Run = (cmd) => {
    const c = cmd.join(" ");
    calls.push(c);
    const o = over(c);
    if (o) return { code: o.code ?? 0, out: o.out ?? "" };
    if (c === "git branch --show-current") return { code: 0, out: "claude/x" };
    if (c.endsWith("branch --show-current")) return { code: 0, out: "master" };
    if (c.includes("/pulls?head=")) return { code: 0, out: "431" };
    if (c === "git rev-parse origin/master") return { code: 0, out: masters.length > 1 ? masters.shift()! : masters[0]! };
    if (c === "git rev-parse HEAD") return { code: 0, out: "h1" };
    if (c.includes("/check-runs")) return { code: 0, out: "test\tcompleted\tsuccess\ne2e\tcompleted\tskipped" };
    if (c.includes("/h1/status")) return { code: 0, out: "none" };
    if (c.startsWith("gh api repos/{owner}/{repo}/pulls/431 -q .mergeable")) return { code: 0, out: "true" };
    return { code: 0, out: "" };
  };
  return { sh, calls, setMasters: (m: string[]) => (masters = m) };
}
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

test("rows are numbered only once master holds still, so master moving during the checks never leaves two rows one number (#562)", async () => {
  const f = fake();
  f.setMasters(["m1", "m2", "m2", "m2"]);
  expect(await go(f.sh)).toBe(431);
  const lastChecks = f.calls.findLastIndex((c) => c.includes("/check-runs"));
  expect(f.calls.filter((c) => c === "bun run ids").length).toBe(1);
  expect(f.calls.findIndex((c) => c === "bun run ids")).toBeGreaterThan(lastChecks);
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
  let n = 0;
  const f = fake((c) => (c.includes("/check-runs") ? { out: n++ < 2 ? "" : "test\tcompleted\tsuccess" } : undefined));
  expect(await go(f.sh)).toBe(431);
  expect(f.calls.filter((c) => c.includes("/check-runs")).length).toBe(4);
});

test("a cancelled run on master is skipped when asking whether master is red", async () => {
  const f = fake();
  await go(f.sh);
  expect(f.calls.find((c) => c.includes("/actions/workflows/"))).toContain('"cancelled"');
});

test("failed checks stop it, and master moving during the checks starts it again", async () => {
  const failing = fake((c) => (c.includes("/check-runs") ? { out: "test\tcompleted\tsuccess\ne2e (3/16)\tcompleted\tfailure" } : undefined));
  await expect(go(failing.sh)).rejects.toThrow("checks failed: e2e (3/16)");
  const f = fake();
  f.setMasters(["m1", "m2", "m2", "m2"]);
  expect(await go(f.sh)).toBe(431);
  expect(f.calls.filter((c) => c.includes("/check-runs")).length).toBe(4); // each pass sees them all done twice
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
  let n = 0;
  const f = fake((c) => (c.includes("/check-runs") ? { out: n++ < 3 ? "test\tcompleted\tsuccess\ne2e\tin_progress\t" : "test\tcompleted\tsuccess\ne2e\tcompleted\tsuccess" } : undefined));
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
  expect(broken.calls.filter((c) => c.includes("/check-runs")).length).toBe(3);
  const status = fake((c) => (c.includes("/h1/status") ? { out: "failure" } : undefined));
  await expect(go(status.sh)).rejects.toThrow("commit status is failure");
  expect(status.calls.some((c) => c.includes("/pulls/431/merge"))).toBe(false);
});
