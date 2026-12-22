# Merging changes and updating Ore

A merge updates the source checkout. The everyday Mac app changes only on deliberate promotion or rollback. The iPhone app changes only when Tyler asks for an install (D433).

## Merge as you go
- Tyler has standing approval for a thread to merge its own PR once CI is green (typecheck, tests, build, e2e), without waiting for his review. Flag anything risky first, such as a change to the library's file format.
- Before merging, run `/code-review` on the PR's diff and fix what it confirms. Self-merge has no other reviewer.
- A risky PR (the library's file format, sync or Ore Cloud, sign-in, a migration, anything that deletes or rewrites library files) also gets `.claude/skills/second-review/`: an AI from another company reviews it in rounds, and the PR merges only on its approval. Why: `/code-review` is the same family as the builder, and these are the changes where a missed bug costs his data (the sync incident of 2026-12-07). Reopen if it finds nothing in its first ten PRs.
- When Tyler questions an open PR in any way, make it a draft at once before looking into it (`gh pr ready --undo <n>` on the Mac; a cloud thread, where `gh pr` is refused, uses `gh api -X POST repos/tyteachestech/ore/pulls/<n>/ccr/convert_to_draft`), and mark it ready again only once his question is settled. If it can't be made a draft, it doesn't merge until he has his answer. Why: a thread merges on green, so a PR he pushed back on could land while it is still being answered (tstack's `full-stop`, 2026-12-18).
- Before reviving an old PR, branch or parked thread, run `.claude/skills/catch-up/`: decide update, rework or close before rebasing.
- Then merge with `bun run ship --reviewed` from the PR's worktree (`packages/core/scripts/ship.ts`). It brings master in, pushes, refuses while master's last *completed* test run, or bench run (its stress job runs on master and nightly, not on PRs), is red (a run cancelled by the next push shows no red, which is how #174's break went unseen until #186), waits for the PR's checks, starts again if master moved meanwhile, then numbers new decisions and findings, fails on any placeholder left, pushes the numbers, squash-merges and pulls `~/Developer/ore`. Merge by hand only when it can't run, and then do those same steps.
- Stacked PRs merge in order, each with master brought in first.
- In a cloud thread `bun run ship` can't run: `gh pr` and `gh run` are refused there, and only `gh api` answers. Its steps by hand: master's last finished runs are green (`gh api "repos/tyteachestech/ore/actions/workflows/test.yml/runs?branch=master&status=completed"`, and `bench.yml` the same, leaving out cancelled ones); the PR's head has every check green (`gh api repos/tyteachestech/ore/commits/<sha>/check-runs`) and its `mergeable_state` is `clean`; `bun packages/core/scripts/ids.ts --check` finds no placeholder on a clean tree (run `bun run ids`, then commit every file it changed, not only `findings.md`: it numbers the placeholder wherever it is named, and the check reads the working tree, so a numbered file left uncommitted passes here and fails on master, as #898's test comment did); then `gh api -X PUT repos/tyteachestech/ore/pulls/<n>/merge -f merge_method=squash -f sha=<head sha>`. On the Mac, update the source checkout with `git -C ~/Developer/ore pull --ff-only`.

## Development and Nightly

- Use a branch worktree and a disposable library. `bun run app:build` builds and verifies a Mac bundle in the Cargo target. The former `app:install` shortcut is retired. Pause pulls while Tyler or a tester is using the checkout.
- [Ore Nightly](guides/nightly.md) has its own bundle identifier, WebDriver, build folder and scratch library. Use it for development checks. Its success or failure leaves the everyday app alone.
- Commits, pulls and merges leave both devices alone. The old Git hooks are inert. Existing launch agents calling `bun run auto-update run` do nothing. The `install` subcommand refuses to schedule an updater. `bun run auto-update uninstall` removes an old job and its plist if needed.

## Publish Ore Cloud

Merging does not change the live service. Use Actions → cloud-deploy → Run workflow on master only when publishing is intended. Enter the full master commit SHA. The deployment checks the latest test, benchmark including stress, and cloud image jobs on that revision. A missing run blocks publication. Run the benchmark or cloud image workflow on master first if the commit did not trigger it. Recheck that the clients already in use support the change. See the [cloud deployment guide](../packages/cloud/README.md#deploy).

## Promote the everyday Mac build

Only promote a chosen, integrated revision. Run from a clean `~/Developer/ore` on master, on an idle Mac with the display unlocked. Use the pinned Bun, Xcode command line tools, Rust, GitHub CLI with read access to this repo, and Playwright WebKit. Quit Ore and keep the Nightly window visible while it measures the session. The command prints the full commit ID and the rollback command on success.

```bash
cd ~/Developer/ore
candidate="$(git rev-parse HEAD)"
bun run app:promote "$candidate"
```

To check a candidate without changing the installed app, append `--check`. A later promotion always performs the checks again. There is no flag to skip a check.

1. The [promotion command](../apps/desktop/scripts/promote.ts) checks the exact SHA against local HEAD and GitHub master. It requires the latest master push's `test.yml` jobs, including both time zones and all 16 journey shards, plus both `bench.yml` jobs, including stress, for that same SHA. A missing, skipped, pending, cancelled or failed check stops it. For a docs-only commit, the scheduled benchmark or a manual `bench.yml` run on that same master revision supplies the missing benchmark.
2. It builds from a fresh, shallow local clone with a disposable home, library, sync settings, cloud address on loopback and Cargo targets. It installs the frozen dependencies without install scripts, audits them and signs the Mac app locally. The [bundle check](../apps/desktop/scripts/check-bundle.ts) creates a temporary library, imports a note and finds it with the signed helper. The signed app must then find the same skill in Today through its own command bridge. The release WebKit check uses that bundle’s CLI. The [five-round native speed check](guides/bench.md) uses a separate Nightly built from the same revision and the same candidate CLI. A single missed target stops promotion. The first launch of the new build is the one number printed but not held against it, since macOS checks a new app on its first open (D444).
3. It stages the complete bundle, verifies its signature, app identifier and both executable hashes, then runs the same helper check on the staged copy. It checks master and CI again and verifies the staged signatures and hashes once more. The installed copy must also be a valid Ore bundle and closed. Both copies must be on a volume that supports atomic exchange. macOS then exchanges the two directories in one operation. The previous app and its CLI remain together under `~/Library/Application Support/Ore/releases/<promoted-sha>/Ore.app`.
4. Open `/Applications/Ore.app` when ready. The release always runs its own `Contents/MacOS/ore-cli`. Development and Nightly can still select a test CLI with `ORE_BIN`. A terminal's `bun link` continues to follow its checkout.

## Roll back the Mac app

Quit Ore. From the repo root, give the ID of the build being **removed**. Reuse the saved `candidate` value or set it to the full SHA in the release folder’s `receipt.json`.

```bash
bun run app:rollback "$candidate"
```

Rollback works offline. It checks both signatures and both pairs of hashes against the receipt before exchanging the directories. A missing, changed or unrelated backup is refused. It verifies both directories exchanged places before removing the rejected candidate. The library, its history and the Git checkout stay as they are. If a process was interrupted, keep the release folder intact. A completed exchange can be rolled back. An attempt interrupted before the exchange can be promoted again with fresh checks.

## iPhone during stabilization

Use the Simulator for testing. `bun run phone:install --status` only reads a paired phone's build number. `--build-only` prepares a local archive without contacting a phone. `--install` builds, puts the build on the paired iPhone and prints what the phone then runs. The bare command refuses. A build number counts commits and can match several branches. The old installer kept no verified rollback archive. The status alone cannot establish which signed copy would restore the phone app. Tyler lifted the pause on 2026-12-16 (D433, amended): a physical install happens when he asks for one. Run `bun run phone:install --install` in `~/Developer/ore` on master. No way back is kept: he said he does not need one.

## What the iPhone holds: look, don't ask

To see Ore's library on Tyler's iPhone, run `bun run phone:pull` on the Mac (Tyler 2026-12-07, after a thread had to wait on his screenshots to check the first Ore Sync). It copies the library off the dev build over Wi-Fi (`devicectl`, the phone already paired from installs) into `~/Library/Caches/ore/phone-library/library`, compares it file by file with `~/Ore` (or `ORE_LIBRARY`), and prints how far each device's Ore Sync has got. About 10 seconds. It only reads: never write to the phone's container or his library from it. It needs Ore Sync on (the library sits in the app's own folder then) and the phone unlocked once since its restart. Ask Tyler only for what files can't show: what a screen looks like, or what he did.

## The Mac session
- A Remote Control session goes offline when the Mac sleeps, and its messages wait until it wakes (2026-11-13: offline 30 min until Tyler wrote). Tyler keeps "Prevent automatic sleeping on power adapter when the display is off" on (System Settings › Battery › Options). When a session comes back after a gap, check `pmset -g log | grep -E "Sleep|Wake"` before blaming anything else.
- Computer use on the Mac: on 2026-11-13 its approval prompt never reached Tyler (denied twice, no prompt shown). Threads now link to his computer with its own computer-use tools (2026-11-20), so ask once when a hands-on pass needs it; if the prompt doesn't reach him, write the pass to `/mnt/project-files/ai-user-testing/` and he runs it himself in Codex or ChatGPT.

## Parallel threads
- `~/Developer/ore` stays on `master`. The installed app and its compiled CLI stay on the selected build (D30). Build branches in a worktree (`git worktree add ../ore-<topic>`), never by checking one out there.
- Bring `origin/master` in before pushing; `bun run ship` does it again before merging, since another thread may have landed.
- After each push, check the PR's checks started. GitHub runs none while a PR conflicts with master, and no event says so: #608 waited 2.5 hours on checks that never ran (2026-11-28).
- New decisions and findings carry placeholders, `D-new-<slug>` in `docs/DECISIONS.md` and `F-new-<slug>` in `docs/reviews/findings.md`, mentioned by those names everywhere in the branch. `bun run ship` runs `bun run ids` once the checks are green and master hasn't moved, and commits (numbered earlier, a master that moved during the checks brought in rows with the same numbers, #562): each placeholder becomes the next free number. Open PRs never claim the same number, and `.gitattributes` (`merge=union`) keeps both sides' new rows in a rebase; the decisions and findings tests catch a duplicate. A run on master fails on any placeholder left there (`bun packages/core/scripts/ids.ts --check`), since one breaks `bun run ids` for every other branch: whoever sees it red names it first.
- Git housekeeping is the thread's job, never Tyler's: do resets, rebases and branch cleanup yourself on the Mac, and never ask him to run a git command. Never rewrite master's history; if it ever must be, the thread that does it also resets `~/Developer/ore`, rebases open PRs and deletes the old branches.
- Name files in NFC Unicode (macOS shows NFD names as untracked).

## Mac load
Five Codex testers at once, each with its own WebKit pages, servers and bridges, froze Tyler's Mac until it restarted (2026-11-15). Three at once held (2026-11-26: 25% free at the lowest, warning pressure for six minutes, never critical; `docs/reviews/2026-11-26-simulated-learner-3x/`), so Tyler set the limit at three, started apart. Reopen it if a run of three goes below 25% free or reaches critical. So:
- Before writing a sweep's prompts, read `docs/reviews/sweeps.md` (every tester so far, its angle and how many real bugs it found, and the ground not yet covered) and pick angles from there; when its triage is done, add a row per tester and strike the ground it took.
- A sweep, a test or a speed run uses one of the kept test libraries by name (`init`, `seed`, `big`, `stress`), never Tyler's own: `docs/guides/test-libraries.md` says what each is for. A sweep that hunts what is slow takes `stress`, on the iPhone build too.
- Run a Codex sweep with `bun run sweep <folder>` from a worktree. The folder holds `sweep.json` (each tester's name and seed, and `bridge`: the bridge's settings, such as `ORE_MOCK_REAL_AI`, `ORE_MOCK_ENRICH`, `ORE_AI` and `ORE_BRIDGE_PAGE_CLOCK` for real AI and moving days; left out, AI answers are canned and the days don't move), an optional `preamble.md` and a `<name>-prompt.md` per tester, written with `{{mac}}`, `{{bridge}}`, `{{phone}}`, `{{webkit}}`, `{{library}}`, `{{phoneLibrary}}` and `{{out}}` for this run's ports and folders (the header of `apps/desktop/scripts/sweep.ts`; `--dry-run` prints the plan). It runs at most three testers, each two minutes after the last so the load check sees what the one before took, a library bigger than the big seed alone, starts each only when the load check passes, never uses a port WebKit refuses, and stops everything it started when it ends or is stopped.
- Anything else that loads the Mac (Playwright, a test instance of Ore, a hand-run tester) runs `bun apps/desktop/scripts/mac-load.ts check` before each start and waits while it fails (below 25% free memory, or three Codex testers already running across all threads), and `mac-load.ts clean <worktree>` when it ends or fails. Clean never stops Tyler's own Ore, `~/Developer/ore` or a Claude session.

## Component catalogs (shadcn MCP)
- `.mcp.json` starts the shadcn MCP server (`bunx --bun shadcn@latest mcp`, no key) in Claude Code sessions on this repo. Approve it once when Claude Code asks; check with `/mcp`.
- It searches the registries in the root `components.json`: shadcn/ui (always on), Cult UI (`@cult-ui`, MIT) and Rare UI (`@rare-ui`). Ask by registry, e.g. "show me `@cult-ui/…`"; a bare name searches only shadcn.
- Rare UI is MIT plus a Commons Clause that bars redistributing its components, which clashes with D120: read it for ideas, never copy its code into Ore. shadcn and Cult UI code may be copied in, restyled to `DESIGN.md`.
- The root `components.json` holds only registries, so `shadcn add` won't write files from it; bring a component in by reading it through the MCP and adapting it by hand.
