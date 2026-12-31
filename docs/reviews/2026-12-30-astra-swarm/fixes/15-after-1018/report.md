# Astra fixes on the seed library

All five assigned findings reproduced. I fixed four app behaviors and strengthened one test. No commits. The runner's port change in `apps/desktop/scripts/sweep.ts` is untouched. No library formats, sync, sign-in, scheduling, prompts or decisions changed.

## [NEWBUG-06] Failed Finish or highlight resize erased an older Undo or Redo

**Fixed.** Both writes now use the existing `History.hold` path. Undo can take the step immediately and the inverse waits for the save. A failed save returns the displaced Redo steps or the oldest of the 50 Undo steps. A new push supersedes the reservation. A visible Redo offer follows the actual history, so it comes back if the save fails while its toast is still there.

| Files | Functions |
| --- | --- |
| `apps/desktop/src/history.ts` | `History.push`, `hold`, `forget`, `watch`, `canRepeat` |
| `apps/desktop/src/Finish.tsx` | `markDone` and its `restore` callback, including the check for Undo during a pending save |
| `apps/desktop/src/Toast.tsx` | `useToast` notification, forget and Redo button rendering |
| `apps/desktop/test/history.test.ts`, `apps/desktop/test/finish-exit.test.tsx` | The three new cases below |

`highlights.ts` already called `hold` in `resize`. No second implementation needed.

- `a refused Finish leaves the previous Redo usable`
- `a refused edge move leaves all 50 older steps available to Undo`
- `a refused edge move restores Redo unless a newer edit replaced it`

[Red](NEWBUG-06-red.txt) 0 passed, 3 failed. The oldest action was missing and both Redo names were undefined. [Green](NEWBUG-06-green.txt) 3 passed, 0 failed. [Related](NEWBUG-06-related.txt) 124 passed across 8 files.

[Original probes](NEWBUG-06-proof.txt) → [after](NEWBUG-06-after.txt). Finish redid the prior Key point 0 → 1 times. Resize went from no Redo to “Action 2” and from 49 to 50 older undos. The base controls kept the previous history. The resize probe uses the actual highlight store with stubbed page ranges. [Mac quote and Redo screenshots](quote-grid.jpg) show the earlier step available above the disk-full error.

**Least certain.** I verified a newer edit superseding an older save and Undo during a save. I did not exercise every possible interleaving of multiple failed writes or the physical iPhone shake gesture.

## [NEWBUG-12] Finish announced success before the status write

**Fixed.** The same held history step can now wait to announce its name. A successful write announces only if the step is still available to undo. The normal closing receipt remains in place. Other quiet notifications keep their timing.

- `apps/desktop/src/util.ts` defines the `pending` kind on `Notify`.
- `apps/desktop/src/Toast.tsx` handles the announcement in `useToast` / `notify` / `hold`.
- `apps/desktop/src/Finish.tsx` requests it in `markDone`. This builds on the hold in [NEWBUG-06].
- `apps/desktop/test/finish-exit.test.tsx` adds `Finish announces success only after the status write succeeds`.

[Red](NEWBUG-12-red.txt) expected empty text, received `Finished “Tides”` during the write. [Green](NEWBUG-12-green.txt) 1 passed with 4 assertions covering the hold, refusal, alert and successful retry. [Related](NEWBUG-12-related.txt) 125 passed across 8 files.

[Before](NEWBUG-12-proof.txt) → [after](NEWBUG-12-after.txt). The polite region said “Finished” both pending and refused, then stayed empty in both states after the fix. The alert still read “Error: Disk full”. [Mac](mac-grid.jpg) and [iPhone](phone-grid.jpg) checks show the visible states. The [WebKit log](webkit.txt) also records the live text on successful retry.

**Least certain.** I measured live-region content and the alert. Native VoiceOver speech and timing were outside the WebKit check.

## [NEWBUG-17] Escape dismissed only the Close quiz hint

**Fixed.** The window key handler in `apps/desktop/src/Finish.tsx` consults `escTaken` for Escape. It keeps the existing checks for composition, Tutor, blocked input and other handled keys.

Added `one Escape closes Finish while the Close quiz hint is showing` to `apps/desktop/e2e/journeys/finish.ts`. **Journey written and not run**, per the batch instructions. The headless test environment did not mount the actual hint, so this belongs in a browser journey. The red and green outputs are from standalone WebKit checks against the supplied page.

[Red](NEWBUG-17-red.txt) the hint disappeared and Free recall remained visible after one Escape. [Green](NEWBUG-17-green.txt) both closed in one press and focus returned to Building Effective Agents. The [related tests](NEWBUG-17-related.txt) passed 38/38. [Before](mac-light-before-escape.png) → [after](mac-light-after-escape.png). The hint-open controls are in [the Mac comparison](mac-grid.jpg).

**Least certain.** The standalone check used the seeded source in the supplied WebKit instance. Integration with the journey runner remains unverified.

## [NEWBUG-19] Adding recall wording sent a second copy of the previous note

**Fixed.** The CLI now sends the previous text only on an explicit `notes --append --with-before` request. Tutor requests it for both Into note and Redo so Undo still uses the snapshot read under the write lock. The core return value, existing note files, append logic and separate editor read stay unchanged.

- `packages/cli/src/cmd-items.ts` changes `itemCommands.notes` usage, options, validation and response.
- `apps/desktop/src/Tutor.tsx` changes `useTutorChat` → `quote` → `append`.
- `packages/core/test/cli-json.test.ts` adds `notes --append sends the previous text only when requested for Tutor Undo`.

[Red](NEWBUG-19-red.txt) expected fewer than 48,543 bytes, got 96,250. [Green](NEWBUG-19-green.txt) 1 passed, 5 assertions including the locked source-note snapshot. This test appends shorter wording than the measurement script below.

The [supplied probe](NEWBUG-19-proof.txt) measured the core object directly. I repeated it at the CLI response boundary with the same 47,014-byte generated skill note and wording, since that is what crosses the bridge. [Before](NEWBUG-19-before.txt) → [after](NEWBUG-19-after.txt), measured compact UTF-8 JSON bytes.

| Response | Before | After |
| --- | ---: | ---: |
| Read | 48,191 | 48,191 |
| Append | 96,270 | 48,242 |
| Total | 144,461 | 96,433 |

That saves 48,028 bytes per measured action. No elapsed-time gain is claimed. In Mac WebKit I used a canned Tutor reply, checked Into note, Undo, a refused Finish, Redo and Undo again, and read the saved note after the writes. The [quote screenshots](quote-grid.jpg) show the three display modes. The probe waits for each write response and expands the toast stack to reach Redo.

**Least certain.** I found only Tutor consuming `before` in Ore. External scripts that use the previous text in the CLI response will also need `--with-before`.

## [NEWBUG-20] The iPhone keyboard guard missed a first-press End defect

**Fixed in tests only.** In `apps/desktop/test/fixtures/native-interaction.tsx`, `searchResults` and its dispatch now exercise two fresh renders. The original full-list, End, Arrow Up and Return path stays. The second holds React's background transition for the remaining rows, confirms the first batch is still on screen, restores React's function, presses End and checks that Return opens the final result. No Palette or list implementation changed.

Test name in `apps/desktop/test/native-interaction.test.ts` is `iPhone Search draws long lists in parts and keeps every option in reach of End, arrows and Return`.

[Proof](NEWBUG-20-proof.txt) used the current fixture's next function, `tab`, as the extraction boundary because `searchBack` is gone. Base rendered 189 immediately and selected 189. Current code rendered 40 and selected 189. Removing only `flushSync` in memory left the old test passing even though End selected 40 of 189. [Red](NEWBUG-20-red.txt) the strengthened fixture rejected the mutation because the last option was unselected. [Green](NEWBUG-20-green.txt) the unchanged app passed all 11 native interaction tests. The mutation lives only in [the preload script](broken.ts).

**Least certain.** The pause is controlled in the isolated React fixture. I did not use a physical iPhone keyboard.

## Checks and scope

- I connected to the existing browser and servers, using the seed and one context at a time. [look.cjs](look.cjs) substituted the updated Mac JS from a scratch build on the served page. The supplied phone Vite page served the updated modules and I intercepted the status write for the failure check. [quote.cjs](quote.cjs) used the updated Mac script with a mock Tutor reply. No live AI, new server, browser launch, benchmark, simulator, or e2e run.
- I inspected 2× captures in light, dark and reduced motion. The [Mac comparison](mac-grid.jpg) runs from the original light build through updated light, dark and reduced motion. Columns show the hint, Escape result, pending save and failure. The [phone comparison](phone-grid.jpg) shows recall, pending save, failure and retry at 390×844. No horizontal overflow was measured. The phone error toast temporarily covers part of Just mark done. Retry worked when the toast cleared. I left the existing layout alone as instructed.
- [Focused CLI and related run](NEWBUG-19-related.txt) had 137 passes and two existing tests timed out at 5 seconds, the busy-index read and the course edit [F1847]. `packages/core/test/preload.ts` documents that Bun 1.4.4 keeps the 30-second limit only for the first file of a nonparallel run. The busy-index test deliberately holds an exclusive lock and `catalog-cache.ts` has a 5-second SQLite busy timeout. Neither timeout was in the append command. I changed no timeouts or existing assertions for these tests.

## Final checks

| Command | Result |
| --- | --- |
| [`bun run typecheck`](typecheck.txt) | Passed, exit 0 |
| [`bun run lint`](lint.txt) | Passed, exit 0 |
| [`bun test --parallel=2`](full-suite.txt) | Incomplete. The sandbox blocked network access to `www.youtube.com` and terminated the command before Bun's summary. The captured output contains 4,219 pass lines and 6 failures. |

All six new or strengthened Bun cases passed in the parallel run, including the first-key mutation guard against the unchanged app. Both earlier CLI timeouts passed there too, in 15,959 ms and 229 ms respectively. The unrun browser journey is excluded from that count.

The six failures logged before termination were outside this batch.

- `packages/cloud/test/library-worker.test.ts` and `packages/cloud/test/worker.test.ts` timed out at startup. Wrangler reported that Node 22.15.0 was below its 22.19.0 minimum.
- `packages/core/test/intake.test.ts` had two screenshot recognition failures. The first lacked the expected `ocr.first` file, and the second reported a macOS `sysctlbyname` failure for `kern.hv_vmm_present`.
- `packages/core/test/sync-watch.test.ts` had two 30-second timeouts in the burst-of-writes and excluded-files cases. Their cause is unverified.

The full suite is **not green**. I left these other areas alone, without changing existing tests or bypassing sandbox limits. `git diff --check` passed.
