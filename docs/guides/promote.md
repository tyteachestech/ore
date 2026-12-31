# Promote and roll back the everyday Mac build

What `bun run app:promote` and `bun run app:rollback` check, step by step. The short version is in `docs/WORKFLOW.md`.

## Promote the everyday Mac build

The automatic installs (`docs/WORKFLOW.md`) run this same command. By hand, run it from a clean `~/Developer/ore` on master. Use the pinned Bun, Xcode command line tools, Rust, GitHub CLI with read access to this repo, and Playwright WebKit. Quit Ore before it finishes: an open Ore refuses the exchange. The command prints the full commit ID and the rollback command on success.

```bash
cd ~/Developer/ore
candidate="$(git rev-parse HEAD)"
bun run app:promote "$candidate"
```

To check a candidate without changing the installed app, append `--check`. A later promotion always performs the checks again. There is no flag to skip a check.

1. The [promotion command](../../apps/desktop/scripts/promote.ts) takes any commit of master, not only the newest, so merges go on while a build is checked (they once froze about 12 hours for one promotion, #860). It requires that commit's own `test.yml` jobs (`test`, `test (another day)` and all ten `e2e` parts), plus the `bench.yml` jobs (`bench` and both `stress` parts) for that same SHA. A missing, skipped, pending, cancelled or failed check stops it. A commit no longer in master's history, or older than the installed build, is refused. Over a build this command didn't install (a downloaded one), whose age it can't tell, only master's newest goes. For a docs-only commit, the scheduled benchmark or a manual `bench.yml` run on that same master revision supplies the missing benchmark.
2. In its own folder, `~/Library/Caches/ore/promote`, it builds from a fresh local copy of just that commit, with a disposable home, library, sync settings, cloud address on loopback and Cargo targets. It installs the frozen dependencies without install scripts, audits them and signs the Mac app with this Mac's Apple Development certificate (below). The [bundle check](../../apps/desktop/scripts/check-bundle.ts) creates a temporary library, imports a note and finds it with the signed helper. The signed app must then find the same skill in Today through its own command bridge. The release WebKit check uses that bundle’s CLI.
3. It stages the complete bundle, verifies its signature, app identifier and both executable hashes, then runs the same helper check on the staged copy. It checks master and CI again and verifies the staged signatures and hashes once more. The installed copy must also be a valid Ore bundle and closed. Both copies must be on a volume that supports atomic exchange. macOS then exchanges the two directories in one operation. The previous app and its CLI remain together under `~/Library/Application Support/Ore/releases/<promoted-sha>/Ore.app`.
4. Open `/Applications/Ore.app` when ready. The release always runs its own `Contents/MacOS/ore-cli`. Development and Nightly can still select a test CLI with `ORE_BIN`. A terminal's `bun link` continues to follow its checkout.

## The certificate

Every build `app:promote` and `app:prepare` make is signed with the Apple Development certificate in the login keychain ([signing.ts](../../apps/desktop/scripts/signing.ts)), found by its kind and never named in this repo. macOS then takes each update for the same app and keeps its permissions. A trial signature comes before the long build. If the certificate is missing or expired, the keychain is locked or Apple's time stamp can't be reached, nothing is built or installed and the message says so. The automatic installs put one notification on the Mac, wait and try again each hour. These certificates last about a year: add a new one in Xcode › Settings › Accounts › Manage Certificates. macOS may ask for the permissions once more after a renewal. It suits only his own devices: a build for others needs the release workflow's Developer ID. `app:build` and Nightly stay signed without a certificate.

## Build ahead

`bun run app:prepare <sha>` does step 2 and stops: the checked bundle waits in `~/Library/Caches/ore/promote-prepare/<sha>`, and only the newest is kept. It asks for no green checks, because it installs nothing. The next `app:promote` of that commit uses it after checking its hashes and signature and running the audit again, and steps 1 and 3 happen as always. The automatic installs build this way beside GitHub's checks, with Ore open, so Ore closes for seconds and not for the whole build.

## Time the installed build

`bun run app:speed` runs the [five-round native speed check](bench.md) on the build now installed: a separate Nightly built from the same commit, using the installed app's own CLI. It needs an idle Mac with the display unlocked, and the Nightly window visible and uncovered. The automatic installs run it once per build when the Mac is left alone, time a miss once more, and warn after the second. It changes nothing: a slow build stays until a faster one or a rollback replaces it (D433).

## Roll back the Mac app

Quit Ore. From the repo root, give the ID of the build being **removed**. Reuse the saved `candidate` value or set it to the full SHA in the release folder’s `receipt.json`.

```bash
bun run app:rollback "$candidate"
```

Rollback pauses automatic installs, or the next pass would put the removed build back. `bun run auto-update install` starts them again. Rollback works offline. It checks both signatures and both pairs of hashes against the receipt before exchanging the directories. A missing, changed or unrelated backup is refused. It verifies both directories exchanged places before removing the rejected candidate. The library, its history and the Git checkout stay as they are. If a process was interrupted, keep the release folder intact. A completed exchange can be rolled back. An attempt interrupted before the exchange can be promoted again with fresh checks.
