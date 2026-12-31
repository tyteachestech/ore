# Merging changes and updating Ore

A merge updates the source checkout. The everyday Mac app and the iPhone's follow by themselves once master is green, also while Tyler uses the Mac (D433).

## Merge as you go
- **Standing approval.** Tyler lets a thread merge its own PR once CI is green, without his review. Flag anything risky first, such as a change to the library's file format.
- **Review first.**
  - Run `/code-review` on the diff and fix what it confirms.
  - A risky PR also gets `.claude/skills/second-review/` and merges only on its approval. Risky means the library's file format, sync, Ore Cloud, sign-in, a migration, or anything that deletes or rewrites library files. Why: these are where a missed bug costs his data (the sync incident of 2026-12-07). Reopen it if the second review finds nothing in its first ten PRs.
- **Tyler questions a PR.** Make it a draft at once: `gh pr ready --undo <n>` on the Mac, `gh api -X POST repos/tyteachestech/ore/pulls/<n>/ccr/convert_to_draft` in a cloud thread. Mark it ready only once his question is settled. If it can't be made a draft, it doesn't merge until he has his answer. Why: a thread merges on green, so a PR he pushed back on could land mid-answer.
- **Old work.** Before reviving an old PR, branch or parked thread, run `.claude/skills/catch-up/`.
- **Merge with `bun run ship --reviewed`** from the PR's worktree (`packages/core/scripts/ship.ts`), on the Mac or in the cloud; it speaks to GitHub only through `gh api`.
  - It brings master in and pushes. Checks already green or running are kept, so a ship that was stopped can just be run again.
  - It refuses while master's last finished test or bench run is red.
  - It waits for every check, and reruns once one that died before any test ran.
  - If master moved meanwhile, it brings it in and runs typecheck and `bun test` here, not the full checks again (D459).
  - It numbers new decisions and findings, pushes the numbers and squash-merges.

  Never merge or run `bun run ids` by hand: hand merges skipped the numbering and left placeholders on master twice (#881, #898).
- **Red master.** `ship` names the open PR labelled `master-red` that is fixing it: wait for that one. If none is named, claim it before you start, by opening a draft PR with that label, so other threads wait instead of fixing the same thing (three threads fixed one red journey at once on 2026-12-14). The labelled PR itself ships through the red.
  - The fault may be any merge's since the last green run, not only the red one's: while one test run goes on master, of the merges waiting behind it only the newest is tested (the others' runs end "cancelled"). Why: on a busy night nearly every master run tested code already replaced, on the machines PRs were waiting for. Reopen it if finding which merge broke master costs more than the wait did.
- **Stacked PRs** merge in order, each with master brought in first.

## Parallel threads
- **Worktrees.** `~/Developer/ore` stays on `master`; build branches in a worktree (`git worktree add ../ore-<topic>`).
- **Check each push.** After pushing, check the PR's checks started: GitHub runs none while a PR conflicts with master, and says nothing (#608 waited 2.5 hours).
- **Placeholders.** New decisions and findings are `D-new-<slug>` in `docs/DECISIONS.md` and `F-new-<slug>` in `docs/reviews/findings.md`, named that way everywhere in the branch.
  - `ship` numbers them once the checks are green and master holds still. Numbered earlier, they clashed with rows master brought in (#562).
  - `.gitattributes` (`merge=union`) keeps both sides' rows in a merge. If a union merge duplicates rows, rebuild the file from master's copy plus your rows.
  - Master's run fails on any placeholder left there.
- **Git housekeeping is the thread's job**, never Tyler's: resets, rebases and branch cleanup. Never rewrite master's history.
- When your PR has merged and you are done, `git worktree remove` each worktree you made, review and tester ones too; first save any report or evidence worth keeping to the project's shared files. Why: by 2026-12-26 about 80 had piled up and held over 30 GB, mostly old checkouts and test output.
- **File names** are NFC Unicode (macOS shows NFD names as untracked).

## Development and Nightly
- **Disposable everything.** Use a worktree and a disposable library. `bun run app:build` builds a Mac bundle in the Cargo target.
- **Nightly for checks.** [Ore Nightly](guides/nightly.md) has its own bundle id, build folder and scratch library; its result leaves the everyday app alone.
- **Pulls, commits and merges install nothing themselves.** Only the job below does. Pause pulls while Tyler or a tester is using the checkout.

## Promote, roll back, publish
- **The Mac and the iPhone follow master.** A launchd job (`apps/desktop/scripts/auto-update.ts`) looks every 5 minutes. When a merge has changed the app, it takes the newest green commit that holds the change. A merge whose checks are still running it builds at once, and installs when they pass. He can be using the Mac: only an open Ore waits, until nobody has touched the Mac for 3 minutes and nothing plays. Then it closes Ore for a few seconds, runs `app:promote` on the build it already made and opens Ore again.
  - `bun run auto-update status` says what the last pass did or waits for; the log is `~/Library/Caches/ore/auto-update.log`. `install` turns it on, `uninstall` off.
  - The iPhone's needs only the phone in reach and Ore not running there. It keeps no way back.
  - The speed check runs after an install, not before it: once per build, when the Mac is unlocked, lit, quiet and left alone. Two misses put a notification on his Mac and a line in `status`, and hold nothing back. A build that breaks off twice gets only the line. `bun run app:speed` runs it by hand.
  - Its last 3 Mac installs can be undone; it removes the older copies it made (134 MB each), never one from an install by hand.
  - `app:rollback` pauses it. Fix master first, then `bun run auto-update install`.
- **Promote the Mac build by hand.** From a clean `~/Developer/ore` on master, run `bun run app:promote "$(git rev-parse HEAD)"` and quit Ore before it finishes. `--check` verifies without installing.
  - It takes any commit of master whose full `test.yml` and `bench.yml` runs there are green, unless the installed build is newer. A merge whose test run was cancelled for a newer one can't be installed: take the next one that is green. Merges can go on meanwhile.
  - It builds from a fresh clone, unless `app:prepare <sha>` already did, and runs the bundle and release checks.
  - It swaps the app atomically, keeping the old one for `bun run app:rollback <sha>`.

  Every step: [promote.md](guides/promote.md).
- **Publish Ore Cloud.** Merging doesn't change the live service. Actions → cloud-deploy → Run workflow, with the full master SHA, only when publishing is intended ([deploy guide](../packages/cloud/README.md#deploy)). First recheck that the clients already in use support the change. It needs that commit's test, bench and cloud image runs: start the bench or image workflow on master yourself if the commit didn't.
- **The iPhone.**
  - Use the Simulator for testing.
  - `bun run phone:install --install` in `~/Developer/ore` on master, by hand, when Tyler asks for one now (D433; no way back is kept).
  - `--status` only reads the phone's build number.

## What the iPhone holds: look, don't ask
`bun run phone:pull` on the Mac copies the library off the dev build (about 10 s, read only) and compares it file by file with `~/Ore`, with each device's Ore Sync progress. It needs Ore Sync on, and the phone unlocked once since its restart. Ask Tyler only for what files can't show.

## The Mac session
- **Sleep.** A Remote Control session goes offline when the Mac sleeps. After a gap, check `pmset -g log | grep -E "Sleep|Wake"` before blaming anything else.
- **Computer use.** Ask once when a hands-on pass needs it. If the prompt doesn't reach him, write the pass to `/mnt/project-files/ai-user-testing/` for him to run.
- **A refused step.** A step the Mac's safety check refuses shows Tyler nothing. Ask him in the thread first, then quote his answer in the session's instructions.

## Mac load
Five Codex testers at once froze Tyler's Mac (2026-11-15). Three held (2026-11-26), so the limit is three, started apart. Reopen it if a run of three goes below 25% free memory or reaches critical.
- **Before a sweep.** Read `docs/reviews/sweeps.md` (each past tester, its angle and yield, the ground left) and add a row per tester after triage.
- **Test libraries.** Use a kept one by name (`init`, `seed`, `big`, `stress`), never Tyler's own (`docs/guides/test-libraries.md`).
- **Codex sweeps.** Run one with `bun run sweep <folder>` from a worktree. The folder holds `sweep.json` and the prompts; the header of `apps/desktop/scripts/sweep.ts` explains them, and `--dry-run` prints the plan. It keeps to three testers and the load check, and stops what it started.
- **Anything else that loads the Mac** (Playwright, a test instance, a hand-run tester): run `bun apps/desktop/scripts/mac-load.ts check` before each start, and wait while it fails. Run `mac-load.ts clean <worktree>` when it ends.

Component catalogs (the shadcn MCP, Cult UI, Rare UI's licence): [component-catalogs.md](guides/component-catalogs.md).
