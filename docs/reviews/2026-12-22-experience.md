# What survives an interruption in Ore?

December 22, 2026. This audit covers two web builds, new and populated scratch libraries, and one isolated sync check. It records observations and proposed checks. Product decisions and shipping remain separate.

## Start with the saved work

- **Add a source.** With a pasted draft open, fail a Browser tab import. The draft disappears. In a separate test, hold a paste that was filed under Learning, then select Teaching too. Both selections appear, but only Learning was sent to the CLI and persisted. Both revisions behaved the same way.
- **Ask Tutor.** Queue a follow-up and reopen the same chat after a reload. The follow-up is missing. Queue two questions about different selected passages instead. Both questions survive but only the first selection travels with them. In a third run, an error in another conversation removed a follow-up from the active queue and put it back in the composer.
- **Sync.** Move a generated folder between the two directory listings. The first sees the entire library. The second sends the missing files as deletions even when the existing stop condition would have protected the other device. See the independent timing check below.

## Revisions and scope

The Mac application's two executable hashes matched the release receipt for `4c8a9b14`. Its web UI was built from that revision and used the installed CLI. The newer web build and CLI used `53434c7a`. The source directories for the app, CLI and core matched `4cd2e946` after a change to one reader test and a findings row. A fresh library initialized with the bundled CLI received nine default skills. The newer code initializes an empty list.

The audit used Bun 1.4.4, muted Playwright WebKit 26.6 and targeted Chromium comparisons. The desktop checks included 720 × 480, 1180 × 800 and 1512 × 982 at 2×. Phone views ran at 390 × 844 in touch WebKit with additional large-text checks at 28/17 scale. Only generated libraries and simulated failure or delay controls were used. The checks did not use a personal library, an installed native window, VoiceOver, a physical iPhone or live AI answers.

The offline report pairs **Ore research.html** with its `research/` folder. It contains screenshots, scripts, measurements and a trace. Review images stay outside Git. The automated regression checks for this pass are linked from [Findings](findings.md).

## Repeating the checks

Run the report’s scripts from an isolated copy of the tested source with the frozen dependencies, preinstalled Playwright browsers and a completed `bun run --cwd apps/desktop build`. The scripts document their own inputs. The source-comparison replay makes a new temporary test library and uses the checkout’s CLI. The earlier bundled-CLI comparison is saved separately.

| Task | Evidence in the report directory |
| --- | --- |
| Draft, slow import, focus, Save and palette selection | `research/verification/README.md`, `research/verification/compare.ts` and `research/master/exercise-and-import.zip` |
| First import, note, Finish, review, reload, phone, seeded errors | `research/Friction.md`, `research/replay.mjs`, `research/friction-measurements.json` |
| Slow notes, lost backlinks, hidden search matches, playback controls | `research/remaining/Reader.md` |
| Home, settings, passage search and two-chat Tutor tests | `research/remaining/Library.md` |
| Rating preview, history, exercise formatting, skill chart | `research/remaining/Review.md` and `review.mjs` |
| Counter definitions and No idea | `research/checks/README.md`, `counters.ts` and `no-idea.mjs` |
| Saving a plan, leaving, returning and recording a use | `research/return/README.md` |
| Five recordings of Add, Tutor and Review with normal and reduced motion | `research/recordings/README.md` and `capture.ts` |
| Partial loss and the second directory scan | `research/remaining/Sync.md`, `storage-check.ts` and `folder-check.ts` |

## What the results establish

The first round recorded 30 interface issues in [Findings](findings.md). Of those, 26 were earlier observations on a separate branch at `3afb1d82`, rechecked here against the newer build. Five further observations are choices for Tyler. The totals exclude the older open records below and the separate sync finding. The [sweep log](sweeps.md) counts shared reproductions once.

- **Visual comparison.** Reproduce a missing second column of icons by scrolling Home in the 238-source seed in wide WebKit. The names and counts paint. All seven icons and gem graphics in the right column are missing. Compare the same data in Chromium and single-column WebKit. Presence in the DOM alone cannot verify this.
- **One lesson.** After a scripted recall response and an application prompt, exercise generation deliberately failed. Reloading removed the visible retry in this simulation. A real backend failure can leave a persistent record. The home timer counts rated review independently of the failure.
- **Two counters.** Ten distinct previously seen exercises were due. Ten correct assisted answers rated Hard gave ten memories kept and zero passes under the stricter retention calculation. A manual override changed the totals. These are different definitions. No change to the scheduling math follows from this comparison.
- **Timing.** In two WebKit runs with the same Explain answer and rating, Done appeared in the first text sample about 0.3 seconds after leaving Review. The full closing sentence appeared at 4.5 seconds with normal motion and in the first sample with reduced motion. This was a comparison of page text in two recordings. It cannot establish a typical wait or what learners noticed.
- **No idea [F2315].** Review revealed the saved answer for an Explain without a grading call or rating write. Finish submitted “no idea” for a check. When points were available they appeared and the next question opened while that request was pending. Live response times remain unverified.
- **Forge [F2312, F2313].** Leaving a reflection saves a draft. Pressing Again records a use. Return also submits it. Typing inside the prefilled plan changes its title. A plan appeared on Home when linked to a skill, with an empty queue and the daily goal still open. It was absent both with five reviews due and just after the queue was cleared.
- **Other controls.** Opening Add from a source did not inherit the skill [F2314]. Creating a skill with Return and filing the source under it worked [F2305]. With 67 command-palette items, all 24 Down presses advanced the selection one item after the pointer stopped moving.

## Independent timing check for sync

The [client’s first check](../../packages/core/src/sync/client.ts) and its upload pass read the directory separately. Use the existing Map-backed remote and devices in [the sync test](../../packages/core/test/sync.test.ts) and seed the Mac folder adapter with `skills.yaml` and twelve exercise files. Sync the two generated devices to agreement. Move the exercise directory intact outside the test library at the indicated point. The main folder stays in place throughout.

| Move | First count | Second count | Exercises remaining on the unchanged peer |
| --- | --- | --- | --- |
| No move | 12 | 12 | 12 |
| Before the safety check | 0 | Paused | 12 |
| After the safety check and before the upload scan | 12 | 0 | 0 |
| Before the safety check, plus an unrelated surviving note | 0 | 0 | 0 |

The last case is the existing partial-loss policy question [F2162]. The third is a separate timing bug. The same stop condition can be tested against the actual upload listing without deciding how many partial deletions should trigger a warning. The run demonstrates a possible effect under forced timing. It provides no estimate of real-world frequency. No real device or server was contacted.

## Returning to Sources after a successful retry

An additional check on `e7dbfcd1` brings the interface total to 31. The [two-device journey](../../apps/desktop/e2e/journeys/two-devices.ts) timed out waiting for a phone error to disappear. The automatic screenshot showed the Mac. I repeated the affected sequence in a disposable checkout of the unchanged app, with a diagnostic journey that also captured the phone.

1. Load the article with its note open. Reload with its folder blocked by the simulated local scan. Wait for the warning on the underlying Sources screen and for the outstanding commands to finish.
2. Make the folder readable and tap Try again in the Reader. The note is editable. The Reader’s alert clears, while Sources keeps its old warning for the full eight-second observation.
3. Return from the note to the article and then to Sources. The recovered article is listed above the other reading material. Sources still says the file cannot be read. A second Try again in Sources clears the warning. The screenshot pair and the recorded states are under `research/verification/reader-return/` in the report.

A refresh for one row [preserves the previous warning](../../apps/desktop/src/source-rows.ts#L127-L132) because other articles may still be unavailable. [Retry in the Reader](../../apps/desktop/src/Reader.tsx#L1423-L1425) rechecks the local files and the note. Compare that with [retry from Sources](../../apps/desktop/src/phone/PhoneApp.tsx#L1301-L1308), which also rereads the list. A future check should keep the warning for a second unreadable article and remove it when the last problem is gone. This observation concerns local discovery of files. It reproduced without the change to Ore Sync.

## When a move does not fit

The baseline [shared client](../../packages/core/src/sync/client.ts) removed old paths first to free space. I put one generated note under a longer path and observed the calls to the [stand-in server](../../packages/core/test/sync.test.ts). With a 76-byte limit the original 68-byte file fit. Removing it succeeded. Uploading the replacement took 87 bytes and was refused. The peer accepted the deletion and had neither path. The device that made the move still had the note and the earlier version was still in history. With a 1,024-byte limit both requests succeeded. The report includes the script under `research/verification/move-while-full.ts`. The small limits simulate a full library. This was a file move, not an edit to a source title in Ore.

The [local fix](../design/ore-sync.md#moving-a-file-in-finder) now keeps the original visible on refusal. In the later edited-file test, the replacement needed 101 bytes. Both an existing device and a fresh device could still read the 68-byte original after advancing the service clock 31 days. With 107 bytes available, a single transaction published the move. The [client tests](../../packages/core/test/sync.test.ts) and [service tests](../../packages/cloud/test/sync.test.ts) also cover lost replies, Finder Undo and a second edit during an upload.

The same client sees identical directory listings for deleting an entire set of generated files one at a time and temporarily moving their folder away. An older synced note outside the folder allows both to propagate. Without it, both pause. See `research/verification/missing-intent.ts`. This illustrates the existing partial-loss question [F2162].
