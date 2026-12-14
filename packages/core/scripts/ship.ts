#!/usr/bin/env bun
// Merges this worktree's PR the one way docs/WORKFLOW.md asks: `bun run ship --reviewed`, after /code-review is clean.
// It brings master in, pushes, waits for the PR's checks, refuses while master's last finished test or bench run is red (and again before merging),
// starts again if master moved meanwhile, then numbers new decisions and findings (`bun run ids`), checks none is
// left, pushes the numbers and squash-merges, then pulls ~/Developer/ore so the app reinstalls. (Retro 2026-11-15: #429 merged with an unnumbered
// finding and turned master red until #430.)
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

/** Throws while master's last finished test or bench run is red: a cancelled or skipped run says nothing about master.
 *  The bench counts too: its stress job runs on master and nightly, not on PRs (bench.yml), so a slowdown a merge
 *  brought stops the merges that start after its run ends. */
function masterRed(sh: Run) {
  for (const [workflow, what] of [["test.yml", "test"], ["bench.yml", "bench"]] as const) {
    const red = sh(["gh", "run", "list", "--workflow", workflow, "--branch", "master", "--status", "completed", "--limit", "20", "--json", "conclusion,url", "-q",
      '[.[] | select(.conclusion != "cancelled" and .conclusion != "skipped")][0] | select(.conclusion != "success") | .url']).out;
    if (!red) continue;
    const again = what === "bench" ? " If it was a busy runner, not a slowdown, run it again: `gh run rerun <its id> --failed`." : "";
    throw new Error(`Master's last finished ${what} run is red (${red}): fix master first.${again}`);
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
  const pr = Number(must(["gh", "pr", "view", "--json", "number", "-q", ".number"], `No PR for ${branch}.`));

  for (let i = 0; i < tries; i++) {
    must(["git", "fetch", "-q", "origin", "master"], "git fetch failed.");
    const master = must(["git", "rev-parse", "origin/master"], "No origin/master.");
    if (sh(["git", "merge-base", "--is-ancestor", "origin/master", "HEAD"]).code !== 0) {
      log("bringing master in…");
      must(["git", "merge", "--no-edit", "origin/master"], "Master doesn't merge in cleanly: resolve it, commit, and ship again.");
    }
    must(["git", "push", "-q", "-u", "origin", branch], "git push failed.");
    masterRed(sh);
    log(`waiting for PR #${pr}'s checks…`);
    const pushed = must(["git", "rev-parse", "HEAD"], "No HEAD.");
    for (let t = 0; ; t++) { // the push's checks take a moment to register, longer on a busy Actions queue
      const n = sh(["gh", "api", `repos/{owner}/{repo}/commits/${pushed}/check-runs`, "-q", ".total_count"]).out;
      if (Number(n) > 0) break;
      if (t >= 36) throw new Error(`No checks registered for ${pushed} after 6 minutes.`);
      await wait(10_000);
    }
    if (sh(["gh", "pr", "checks", String(pr), "--watch", "--fail-fast"], { live: true }).code !== 0) throw new Error(`PR #${pr}'s checks failed.`);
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
      // "not mergeable" (#562): wait until it says.
      for (let t = 0; ; t++) {
        const m = sh(["gh", "pr", "view", String(pr), "--json", "mergeable", "-q", ".mergeable"]).out;
        if (m === "MERGEABLE") break;
        if (m === "CONFLICTING") throw new Error(`PR #${pr} conflicts with master after numbering: merge master in and ship again.`);
        if (t >= 30) throw new Error(`GitHub hadn't said whether PR #${pr} merges after 5 minutes.`);
        await wait(10_000);
      }
    }
    // Again just before merging: a stress run on master that ended red while this PR's checks ran stops it here.
    masterRed(sh);
    const head = must(["git", "rev-parse", "HEAD"], "No HEAD.");
    const merge = sh(["gh", "pr", "merge", String(pr), "--squash", "--match-head-commit", head]);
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
      throw new Error(`gh pr merge failed.\n${merge.out}`);
    }
    log(`merged PR #${pr}`);
    if (existsSync(live) && sh(["git", "-C", live, "branch", "--show-current"]).out === "master") {
      const r = sh(["git", "-C", live, "pull", "-q", "--ff-only"]);
      log(r.code === 0 ? "pulled ~/Developer/ore: the app reinstalls in the background (~/Library/Caches/ore/app-install.log)" : `couldn't pull ~/Developer/ore:\n${r.out}`);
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
