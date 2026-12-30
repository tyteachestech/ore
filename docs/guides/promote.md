# Promote and roll back the everyday Mac build

What `bun run app:promote` and `bun run app:rollback` check, step by step. The short version is in `docs/WORKFLOW.md`.

## Promote the everyday Mac build

The automatic installs (`docs/WORKFLOW.md`) run this same command. By hand, run it from a clean `~/Developer/ore` on master, on an idle Mac with the display unlocked. Use the pinned Bun, Xcode command line tools, Rust, GitHub CLI with read access to this repo, and Playwright WebKit. Quit Ore and keep the Nightly window visible while it measures the session. The command prints the full commit ID and the rollback command on success.

```bash
cd ~/Developer/ore
candidate="$(git rev-parse HEAD)"
bun run app:promote "$candidate"
```

To check a candidate without changing the installed app, append `--check`. A later promotion always performs the checks again. There is no flag to skip a check.

1. The [promotion command](../../apps/desktop/scripts/promote.ts) takes any commit of master, not only the newest, so merges go on while a build is checked (they once froze about 12 hours for one promotion, #860). It requires that commit's own `test.yml` jobs (`test` and all ten `e2e` parts), plus both `bench.yml` jobs, including stress, for that same SHA. A missing, skipped, pending, cancelled or failed check stops it. A commit no longer in master's history, or older than the installed build, is refused. Over a build this command didn't install (a downloaded one), whose age it can't tell, only master's newest goes. For a docs-only commit, the scheduled benchmark or a manual `bench.yml` run on that same master revision supplies the missing benchmark.
2. In its own folder, `~/Library/Caches/ore/promote`, it builds from a fresh local copy of just that commit, with a disposable home, library, sync settings, cloud address on loopback and Cargo targets. It installs the frozen dependencies without install scripts, audits them and signs the Mac app locally. The [bundle check](../../apps/desktop/scripts/check-bundle.ts) creates a temporary library, imports a note and finds it with the signed helper. The signed app must then find the same skill in Today through its own command bridge. The release WebKit check uses that bundle’s CLI. The [five-round native speed check](bench.md) uses a separate Nightly built from the same revision and the same candidate CLI. A single missed target stops promotion. The first launch of the new build is the one number printed but not held against it, since macOS checks a new app on its first open (D444).
3. It stages the complete bundle, verifies its signature, app identifier and both executable hashes, then runs the same helper check on the staged copy. It checks master and CI again and verifies the staged signatures and hashes once more. The installed copy must also be a valid Ore bundle and closed. Both copies must be on a volume that supports atomic exchange. macOS then exchanges the two directories in one operation. The previous app and its CLI remain together under `~/Library/Application Support/Ore/releases/<promoted-sha>/Ore.app`.
4. Open `/Applications/Ore.app` when ready. The release always runs its own `Contents/MacOS/ore-cli`. Development and Nightly can still select a test CLI with `ORE_BIN`. A terminal's `bun link` continues to follow its checkout.

## Roll back the Mac app

Quit Ore. From the repo root, give the ID of the build being **removed**. Reuse the saved `candidate` value or set it to the full SHA in the release folder’s `receipt.json`.

```bash
bun run app:rollback "$candidate"
```

Rollback pauses automatic installs, or the next pass would put the removed build back. `bun run auto-update install` starts them again. Rollback works offline. It checks both signatures and both pairs of hashes against the receipt before exchanging the directories. A missing, changed or unrelated backup is refused. It verifies both directories exchanged places before removing the rejected candidate. The library, its history and the Git checkout stay as they are. If a process was interrupted, keep the release folder intact. A completed exchange can be rolled back. An attempt interrupted before the exchange can be promoted again with fresh checks.
