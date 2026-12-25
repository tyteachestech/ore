#!/usr/bin/env bun
// Merges this worktree's PR the one way docs/WORKFLOW.md asks: `bun run ship --reviewed`, after /code-review is clean.
// It brings master in, pushes, waits for the PR's checks, refuses while master's last finished test or bench run is red (and again before merging),
// starts again if master moved meanwhile, then numbers new decisions and findings (`bun run ids`), checks none is
// left, pushes the numbers and squash-merges, then pulls ~/Developer/ore without installing a build. (Retro 2026-11-15: #429 merged with an unnumbered
// finding and turned master red until #430.)
// It speaks to GitHub only through `gh api` (REST), the one gh command a cloud thread may run: with `gh pr` and `gh run`
// it ran only on the Mac, so cloud threads merged by hand, skipped steps and left placeholders on master (#881, #898).
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type Run = (cmd: string[], opts?: { cwd?: string; live?: boolean }) => { code: number; out: string };

export const run: Run = (cmd, opts = {}) => {
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd: opts.cwd, encoding: "utf8", stdio: opts.live ? "inherit" : "pipe" });
  // A command that worked answers on stdout; stderr joins only to say why one failed (gh 2.106 writes hints there).
  const code = r.status ?? 1;
  return { code, out: (code === 0 ? (r.stdout ?? "") : `${r.stdout ?? ""}${r.stderr ?? ""}`).trim() };
};

type Opts = { sh: Run; log: (s: string) => void; reviewed: boolean; wait?: (ms: number) => Promise<unknown>; tries?: number; live?: string };

const REPO = "repos/{owner}/{repo}";
/** A finished check that says the PR may merge. */
const PASSED = new Set(["success", "skipped", "neutral"]);
/** The label a PR fixing a red master carries, so other threads wait for it instead of fixing the same thing. */
export const RED_LABEL = "master-red";

/** Throws while master's last finished test or bench run is red: a cancelled or skipped run says nothing about master.
 *  The bench counts too: its stress job runs on master and nightly, not on PRs (bench.yml), so a slowdown a merge
 *  brought stops the merges that start after its run ends. The message names the PR already fixing it: on 2026-12-14
 *  three threads fixed the same red journey at once (#785, #787, #788) because none could see the others. */
function masterRed(sh: Run, pr: number) {
  for (const [workflow, what] of [["test.yml", "test"], ["bench.yml", "bench"]] as const) {
    const red = sh(["gh", "api", `${REPO}/actions/workflows/${workflow}/runs?branch=master&status=completed&per_page=20`, "-q",
      '[.workflow_runs[] | select(.conclusion != "cancelled" and .conclusion != "skipped")][0] | select(.conclusion != "success") | .html_url']).out;
    if (!red) continue;
    const again = what === "bench" ? ` If it was a busy runner, not a slowdown, run it again: \`gh api -X POST ${REPO}/actions/runs/${red.split("/").pop()}/rerun-failed-jobs\`.` : "";
    const claims = sh(["gh", "api", `${REPO}/issues?labels=${RED_LABEL}&state=open`, "-q", '.[] | select(.pull_request) | "#\\(.number) \\(.title)"']);
    if (claims.code !== 0) throw new Error(`Master's last finished ${what} run is red (${red}). Couldn't look up who is fixing it:\n${claims.out}`);
    const fixing = claims.out.split("\n").filter(Boolean);
    // The fix itself ships through a red master: it is what turns it green.
    if (fixing.some((l) => l.startsWith(`#${pr} `))) continue;
    const who = fixing.length
      ? ` Already being fixed in ${fixing.join(", ")}: wait for it, don't fix it again.`
      : ` Nobody has claimed it: before you start, open a draft PR labelled ${RED_LABEL}, so other threads wait instead of fixing it too.`;
    throw new Error(`Master's last finished ${what} run is red (${red}).${who}${again}`);
  }
}

/** Waits for every check on a commit to finish; throws naming the ones that failed. Ore's checks are all Actions
 *  check runs; a commit status (an outside service) would count too, so the commit's combined status must not fail. */
async function checks(sh: Run, sha: string, wait: (ms: number) => Promise<unknown>, log: (s: string) => void) {
  let done = 0, errors = 0;
  for (let t = 0; ; t++) {
    const r = sh(["gh", "api", `${REPO}/commits/${sha}/check-runs?per_page=100`, "-q", '.check_runs[] | [.name, .status, (.conclusion // "")] | @tsv']);
    const status = sh(["gh", "api", `${REPO}/commits/${sha}/status`, "-q", 'if .total_count == 0 then "none" else .state end']);
    if (r.code !== 0 || status.code !== 0) {
      if (++errors >= 3) throw new Error(`Couldn't read the checks of ${sha}:\n${r.code ? r.out : status.out}`);
      await wait(30_000);
      continue;
    }
    errors = 0;
    if (status.out === "failure" || status.out === "error") throw new Error(`The PR's checks failed: a commit status is ${status.out}.`);
    const rows = r.out.split("\n").filter(Boolean).map((l) => l.split("\t") as [string, string, string]);
    // Its checks take a moment to register after a push, longer on a busy Actions queue.
    if (!rows.length && t >= 36) throw new Error(`No checks registered for ${sha} after 6 minutes.`);
    const failed = rows.filter(([, status, c]) => status === "completed" && !PASSED.has(c)).map(([name]) => name);
    if (failed.length) throw new Error(`The PR's checks failed: ${failed.join(", ")}.`);
    // All finished, seen twice in a row: a workflow that starts late registers its checks after the first ones end.
    done = rows.length && rows.every(([, s]) => s === "completed") && status.out !== "pending" ? done + 1 : 0;
    if (done === 2) return;
    if (t % 20 === 19) log(`${rows.filter(([, s]) => s === "completed").length} of ${rows.length} checks done…`);
    await wait(rows.length ? 30_000 : 10_000);
  }
}

export async function ship({ sh, log, reviewed, wait = Bun.sleep, tries = 3, live = join(homedir(), "Developer/ore") }: Opts): Promise<number> {
  const must = (cmd: string[], why: string) => {
    const r = sh(cmd);
    if (r.code !== 0) throw new Error(`${why}\n${r.out}`);
    return r.out;
  };
  if (!reviewed) throw new Error("Run /code-review on the PR's diff and fix what it confirms, then: bun run ship --reviewed");
  const branch = must(["git", "branch", "--show-current"], "Not on a branch.");
  if (branch === "master" || !branch) throw new Error("Ship from the PR's branch, not master.");
  if (must(["git", "status", "--porcelain"], "git status failed.")) throw new Error("Commit or put away your changes first.");
  const pr = Number(must(["gh", "api", `${REPO}/pulls?head={owner}:${branch}&state=open`, "-q", ".[0].number"], `No PR for ${branch}.`));
  if (!pr) throw new Error(`No open PR for ${branch}.`);

  for (let i = 0; i < tries; i++) {
    must(["git", "fetch", "-q", "origin", "master"], "git fetch failed.");
    const master = must(["git", "rev-parse", "origin/master"], "No origin/master.");
    if (sh(["git", "merge-base", "--is-ancestor", "origin/master", "HEAD"]).code !== 0) {
      log("bringing master in…");
      must(["git", "merge", "--no-edit", "origin/master"], "Master doesn't merge in cleanly: resolve it, commit, and ship again.");
    }
    must(["git", "push", "-q", "-u", "origin", branch], "git push failed.");
    masterRed(sh, pr);
    log(`waiting for PR #${pr}'s checks…`);
    await checks(sh, must(["git", "rev-parse", "HEAD"], "No HEAD."), wait, log);
    must(["git", "fetch", "-q", "origin", "master"], "git fetch failed.");
    if (must(["git", "rev-parse", "origin/master"], "No origin/master.") !== master) {
      log("master moved while the checks ran: again");
      continue;
    }
    // Numbered only now, with master holding still: numbered before the checks, a master that moved meanwhile brought
    // in rows with the same numbers, and the merge that followed left two rows one number (#562, three times).
    must(["bun", "run", "ids"], "bun run ids failed.");
    must(["bun", "packages/core/scripts/ids.ts", "--check"], "A placeholder is still left (an F-new or D-new name with no row to number).");
    const numbered = !!sh(["git", "status", "--porcelain"]).out;
    if (numbered) {
      must(["git", "commit", "-qam", "Number new decisions and findings"], "Couldn't commit the numbers.");
      must(["git", "push", "-q", "-u", "origin", branch], "git push failed.");
      log("numbered new decisions and findings");
      // Just after a push GitHub has not yet worked out whether the PR merges, and a merge then is refused as
      // "not mergeable" (#562): wait until it says. The numbers need no new checks: master requires none, and
      // they change only names the checks just passed with.
      for (let t = 0; ; t++) {
        const m = sh(["gh", "api", `${REPO}/pulls/${pr}`, "-q", ".mergeable"]).out;
        if (m === "true") break;
        if (m === "false") throw new Error(`PR #${pr} conflicts with master after numbering: merge master in and ship again.`);
        if (t >= 30) throw new Error(`GitHub hadn't said whether PR #${pr} merges after 5 minutes.`);
        await wait(10_000);
      }
    }
    // Again just before merging: a stress run on master that ended red while this PR's checks ran stops it here.
    masterRed(sh, pr);
    const head = must(["git", "rev-parse", "HEAD"], "No HEAD.");
    const merge = sh(["gh", "api", "-X", "PUT", `${REPO}/pulls/${pr}/merge`, "-f", "merge_method=squash", "-f", `sha=${head}`]);
    if (merge.code !== 0) {
      // A refused merge leaves the numbers pushed. Master's next rows then take the same numbers, and bringing it in
      // gives two rows one number (F885): the numbers go back to placeholders, to be given again once master is in.
      if (numbered) {
        must(["git", "revert", "--no-edit", "HEAD"], "Couldn't take the numbers back after the refused merge.");
        must(["git", "push", "-q", "-u", "origin", branch], "git push failed.");
        log("the merge was refused: took the numbers back");
      }
      if (/base branch was modified/i.test(merge.out)) {
        log("master moved just before the merge: again");
        continue;
      }
      throw new Error(`The merge was refused.\n${merge.out}`);
    }
    log(`merged PR #${pr}`);
    if (existsSync(live) && sh(["git", "-C", live, "branch", "--show-current"]).out === "master") {
      const r = sh(["git", "-C", live, "pull", "-q", "--ff-only"]);
      log(r.code === 0 ? "pulled ~/Developer/ore. Everyday builds are unchanged." : `couldn't pull ~/Developer/ore:\n${r.out}`);
    }
    return pr;
  }
  throw new Error(`Master moved ${tries} times while the checks ran: ship again.`);
}

if (import.meta.main) {
  await ship({ sh: run, log: console.log, reviewed: process.argv.includes("--reviewed") }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
