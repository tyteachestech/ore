#!/usr/bin/env bun
// Merges this worktree's PR the one way docs/WORKFLOW.md asks: `bun run ship --reviewed`, after /code-review is clean.
// It waits for the PR's checks (bringing master in first unless they are green or running already), refuses while master's last finished test or bench run is
// red (and again before merging), tries the mix here if master moved meanwhile (typecheck and unit tests, D459), then numbers new decisions and findings (`bun run ids`), checks none is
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
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd: opts.cwd, encoding: "utf8", stdio: opts.live ? "inherit" : "pipe", maxBuffer: 1 << 28 }); // the whole suite's output passes the default 1 MB, which kills it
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

/** The steps that come before any of Ore's own code runs. */
const SETUP = /^(Set up job|Initialize containers|Run (actions\/|oven-sh\/|\.\/\.github\/actions\/|bun install))/;

/** The runs to start once more, when every failed check died while setting up (a lost runner, a checkout or install that
 *  failed) and has not been rerun before; nothing when any of them got as far as Ore's code, since that failure is real. */
function diedSettingUp(sh: Run, jobs: string[]): string[] {
  const runs = new Set<string>();
  for (const id of jobs) {
    const r = sh(["gh", "api", `${REPO}/actions/jobs/${id}`, "-q",
      '[.run_id, .run_attempt, (if (.steps | length) == 0 then "Set up job" else ([.steps[] | select(.conclusion != "success" and .conclusion != "skipped")][0].name // "") end)] | @tsv']);
    const [runId, attempt, step] = r.out.split("\t");
    if (r.code !== 0 || attempt !== "1" || !SETUP.test(step ?? "")) return [];
    runs.add(runId!);
  }
  return [...runs];
}

/** Whether a commit's checks are running or have passed, test.yml's among them (a quicker workflow registers first), with none failed. */
function underway(sh: Run, sha: string): boolean {
  const { rows, status, error } = read(sh, sha);
  return !error && rows.some(([name]) => name === "test") && rows.every(([, s, c]) => s !== "completed" || PASSED.has(c)) && status !== "failure" && status !== "error";
}

/** A commit's check runs (name, status, conclusion, id) and its combined commit status. */
function read(sh: Run, sha: string) {
  const r = sh(["gh", "api", `${REPO}/commits/${sha}/check-runs?per_page=100`, "-q", '.check_runs[] | [.name, .status, (.conclusion // ""), .id] | @tsv']);
  const status = sh(["gh", "api", `${REPO}/commits/${sha}/status`, "-q", 'if .total_count == 0 then "none" else .state end']);
  return {
    rows: r.out.split("\n").filter(Boolean).map((l) => l.split("\t") as [string, string, string, string]),
    status: status.out,
    error: r.code !== 0 ? r.out || "no answer" : status.code !== 0 ? status.out || "no answer" : "",
  };
}

/** Waits for every check on a commit to finish; throws naming the ones that failed. Ore's checks are all Actions
 *  check runs; a commit status (an outside service) would count too, so the commit's combined status must not fail. */
async function checks(sh: Run, sha: string, wait: (ms: number) => Promise<unknown>, log: (s: string) => void) {
  let done = 0, errors = 0;
  const rerun = new Set<string>();
  for (let t = 0; ; t++) {
    const { rows, status, error } = read(sh, sha);
    if (error) {
      if (++errors >= 3) throw new Error(`Couldn't read the checks of ${sha}:\n${error}`);
      await wait(30_000);
      continue;
    }
    errors = 0;
    if (status === "failure" || status === "error") throw new Error(`The PR's checks failed: a commit status is ${status}.`);
    // Its checks take a moment to register after a push, longer on a busy Actions queue.
    if (!rows.length && t >= 36) throw new Error(`No checks registered for ${sha} after 6 minutes.`);
    const failed = rows.filter(([, s, c]) => s === "completed" && !PASSED.has(c));
    if (failed.length) {
      const runs = diedSettingUp(sh, failed.map(([, , , id]) => id));
      if (!runs.length) throw new Error(`The PR's checks failed: ${failed.map(([name]) => name).join(", ")}.`);
      // GitHub reruns a run's failed jobs only once the whole run has ended, and lists the old failure a moment longer.
      if (rows.every(([, s]) => s === "completed")) for (const id of runs.filter((id) => !rerun.has(id))) {
        const r = sh(["gh", "api", "-X", "POST", `${REPO}/actions/runs/${id}/rerun-failed-jobs`]);
        // GitHub refuses a cloud thread's rerun (#913: "Resource not accessible by integration"). A failed check makes the next
        // ship bring master in, which starts them all over.
        if (r.code !== 0) throw new Error(`${failed.map(([name]) => name).join(", ")} died before any test ran, and couldn't be rerun from here. Ship again once master has moved, which starts the checks over, or from the Mac now.\n${r.out}`);
        rerun.add(id);
        log(`${failed.map(([name]) => name).join(", ")} died before any test ran: rerunning once`);
      }
      done = 0;
      await wait(30_000);
      continue;
    }
    // All finished, seen twice in a row: a workflow that starts late registers its checks after the first ones end.
    done = rows.length && rows.every(([, s]) => s === "completed") && status !== "pending" ? done + 1 : 0;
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

  const fetch = () => must(["git", "fetch", "-q", "origin", "master"], "git fetch failed.");
  const behind = () => sh(["git", "merge-base", "--is-ancestor", "origin/master", "HEAD"]).code !== 0;
  const mergeMaster = () => must(["git", "merge", "--no-edit", "origin/master"], "Master doesn't merge in cleanly: resolve it, commit, and ship again.");
  const head = () => must(["git", "rev-parse", "HEAD"], "No HEAD.");

  fetch();
  masterRed(sh, pr);
  // Checks already green or running are kept: bringing master in here would start them over, and a cloud thread's ship
  // is often stopped while it waits and run again.
  if (!underway(sh, head())) {
    if (behind()) {
      log("bringing master in…");
      mergeMaster();
    }
    must(["git", "push", "-q", "-u", "origin", branch], "git push failed.");
    log(`waiting for PR #${pr}'s checks…`);
  }
  await checks(sh, head(), wait, log);

  for (let i = 0; i < tries; i++) {
    fetch();
    if (behind()) {
      // Every move of master used to start the full checks over: PR #780 went green six times in 12 hours. Now the mix is
      // tried here, on what a clash between two green changes breaks first, and master's own full run follows the merge.
      log("master moved: trying the PR on it here (typecheck, unit tests)…");
      mergeMaster();
      // Four test files at a time: one at a time took 6 minutes in the cloud, and master moved twice while #920 was tried.
      for (const cmd of [["bun", "install", "--frozen-lockfile"], ["bun", "run", "typecheck"], ["bun", "test", "--parallel=4"]]) {
        const r = sh(cmd);
        if (r.code !== 0) throw new Error(`With master brought in, \`${cmd.join(" ")}\` fails: fix it, commit, and ship again.\n${r.out.slice(-4000)}`);
      }
      fetch();
      if (behind()) {
        log("master moved again");
        continue;
      }
    }
    // Numbered only now, with master holding still: numbered before the checks, a master that moved meanwhile brought
    // in rows with the same numbers, and the merge that followed left two rows one number (#562, three times).
    must(["bun", "run", "ids"], "bun run ids failed.");
    must(["bun", "packages/core/scripts/ids.ts", "--check"], "A placeholder is still left (an F-new or D-new name with no row to number).");
    const numbered = !!sh(["git", "status", "--porcelain"]).out;
    if (numbered) {
      must(["git", "commit", "-qam", "Number new decisions and findings"], "Couldn't commit the numbers.");
      log("numbered new decisions and findings");
    }
    // Something new to push: the numbers, or master brought in just now.
    if (numbered || sh(["git", "rev-parse", `origin/${branch}`]).out !== head()) {
      must(["git", "push", "-q", "-u", "origin", branch], "git push failed.");
      // Just after a push GitHub has not yet worked out whether the PR merges, and a merge then is refused as
      // "not mergeable" (#562): wait until it says. This push needs no new checks: master requires none,
      // the numbers change only names, and master brought in was tried here.
      for (let t = 0; ; t++) {
        const m = sh(["gh", "api", `${REPO}/pulls/${pr}`, "-q", ".mergeable"]).out;
        if (m === "true") break;
        // Its no can be about the push before (#922: "conflicts" with a master the branch already held).
        if (m === "false" && (fetch(), behind())) throw new Error(`PR #${pr} conflicts with master: merge master in and ship again.`);
        if (t >= 30) throw new Error(`GitHub hadn't said whether PR #${pr} merges after 5 minutes.`);
        await wait(10_000);
      }
    }
    // Again just before merging: a stress run on master that ended red while this PR's checks ran stops it here.
    masterRed(sh, pr);
    const merge = sh(["gh", "api", "-X", "PUT", `${REPO}/pulls/${pr}/merge`, "-f", "merge_method=squash", "-f", `sha=${head()}`]);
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
  throw new Error(`Master moved ${tries} times while the PR was tried on it: ship again.`);
}

if (import.meta.main) {
  await ship({ sh: run, log: console.log, reviewed: process.argv.includes("--reviewed") }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
