# Reader and Review speed · 30 December 2026

Four fixed, one skipped. All timings below are measured medians in milliseconds, five observations per side on the supplied WebKit pages with the big library. Each comparison uses the same route and target. These numbers describe this Mac under shared load. The iPhone page is a touch viewport in WebKit.

| Action | Before | After | Result |
| --- | ---: | ---: | --- |
| Lift to usable Keep on iPhone [SPEED-03] | 312 | 12 | Fixed |
| Collected to usable note field with Reduce Motion [SPEED-07] | 335 | 35 | Fixed |
| Find the stopped position in a long book [SPEED-05] | Mac 18, iPhone 20 | Mac 1, iPhone 1 | Fixed |
| No idea to Open in source on Mac [SPEED-02] | 80 | — | Skipped because four journeys would need new setup |
| Choose skills confirmation to first question on Mac [SPEED-09] | 138 | 90 | Fixed, same opening exercise |

The files below are relative to `apps/desktop/` unless linked here. I left the two base drafts and the runner's port change in place. No commit, test expectation changes, new UI or changes to library formats, scheduling, sync or prompts.

## Lift after a settled selection [SPEED-03] · Fixed

**Change.** In `src/Reader.tsx`, the iPhone selection effect (`offer`, `settle`, `moved`, `pressed`, `lifted`) remembers static endpoints when 300 ms elapse while held. The last lift gives the touch event a task to finish, then checks containment, a nonempty selection, matching endpoints and fingers up. Selection changes, movement, scroll, another press and cancellation reset that shortcut. Keep still receives a cloned range.

**Proof.** [mark.cjs](mark.cjs) test “Lifting settled words offers Keep without a second 300 ms timer” went from [five extra timers](SPEED-03-red.txt) to [zero](SPEED-03-green.txt). Five selections on different words took [312](mk-b.jsonl) → [12](mk-a.jsonl) ms. Each tap made one highlight. Lift to the bar itself took [310](se-b.jsonl) → [11](se-a.jsonl) ms. [Moving a handle 48 ms before lift](mv-a.jsonl) still left 257 and 259 ms to wait. [Additional probes](touch-check.txt) covered a short hold, movement, another finger, cancel, scroll, a removed selection, low text, Keep and Undo. The low word ended 23.8 pt above the bar. [153 Reader tests passed](reader-tests.txt).

**Screen.** [Light before](keep-light-before.png) / [after](keep-light-after.png) and [dark before](keep-dark-before.png) / [after](keep-dark-after.png). I added the journey “phone: lift offers settled words at once, but a moved handle still has to settle” in `e2e/journeys/phone-highlights.ts`. It was not run, per the batch.

**Least certain.** Native iOS selection handles and the Copy menu. The holds used DOM ranges and touch events, with Playwright taps for Keep.

## Jump from Collected [SPEED-07] · Fixed

**Change.** `src/Reader.tsx`, `onSource`. The phone defers until the next task under Reduce Motion and keeps the existing 320 ms delay for the slide otherwise. A detached Reader cannot run the jump. The Mac path remains synchronous. Transcript opening still has its two frames.

**Proof.** [phone.cjs](phone.cjs) test “Collected waits for the slide only when motion is enabled” saw [five 320 ms timers with zero-duration transitions](SPEED-07-red.txt), then [none](SPEED-07-green.txt). The field took [335](cj-b.jsonl) → [35](cj-a.jsonl) ms. [Ordinary motion](cj-normal.jsonl) still waited for the slide in all five jumps, median 339 ms. The note took focus on tap and held it after 380 ms. [Extra cases](jump-extra.txt) passed for Asked here, Jump to the passage, the Open menu command and a missing passage, with test data substituted in the page. [27 related tests passed](jump-tests.txt).

**Screen.** [Light before](jump-light-slow.png) / [after](jump-light-fast.png) and [dark before](jump-dark-slow.png) / [after](jump-dark-fast.png).

**Least certain.** The native keyboard and the timing of a folded video transcript on a device. I checked the field in WebKit, without a software keyboard.

## Remember the stopped position [SPEED-05] · Fixed

**Change.** `src/Reader.tsx` calls `lastBlockBefore` only from `noteReached`'s text branch. `src/Focus.tsx` uses the existing `blocksOf` and `rectOf` rules starting in the slab containing the reading edge, then walks back if needed. `src/slabs.ts` exports its existing `firstBelow`. The full search remains for unsplit text, gaps and content outside slabs such as expanded book matter. Audio, keyboard focus, place anchoring, stopped and furthest offsets keep their existing rules.

**Proof.** [book-check.cjs](book-check.cjs) caught 9,000 candidates at each stop. In `test/last-block.test.ts`, “the last block reached stops at the reading edge, without measuring later chapters” initially lacked its export, then measured the later chapter three times with the original expression extracted unchanged. “expanded matter outside the slabs and unsplit text still count” covers the fallback. [Red](SPEED-05-red.txt) → [green](SPEED-05-green.txt), zero visits to the later chapter. [57 related tests passed](book-tests.txt).

The in-page book had 646,781 characters, 8,000 paragraphs and 1,000 headings. I measured from the pane rectangle in `band()` through the `ore.stopped` write, including the new section search. The 150 ms scroll-idle wait is excluded. Median geometry reads after the first frame fell from 9,004 to 182 and candidate blocks from 9,000 to 171 on both devices. The saved offsets matched at all five stops on each.

| Device | Synchronous ms | Stopped offsets at 340, 480, 620, 760, 900 px |
| --- | --- | --- |
| Mac | [18](bm-b.jsonl) → [1](bm-a.jsonl) | 863, 1017, 1171, 1248, 1416 |
| iPhone | [20](bi-b.jsonl) → [1](bi-a.jsonl) | 863, 1017, 1171, 1248, 1339 |

I also compared the saved words against a full scan after long jumps, at a slab boundary and on immediate blur on [Mac](book-extra-mac.txt) and [iPhone](book-extra-phone.txt).

**Screen.** Matching before and after screenshots on Mac in [light](book-mac-light-after.png) and [dark](book-mac-dark-after.png), and iPhone in [light](book-phone-light-after.png) and [dark](book-phone-dark-after.png). Each corresponding `-before.png` file is byte-identical.

**Least certain.** The synthetic book has many short paragraphs. Mixed media or an expanded section can still require the full scan. I did not test a physical cross-device return.

## Open in source after No idea [SPEED-02] · Skipped

**Proof and blocker.** [review-check.cjs](review-check.cjs), “No idea reuses the active source”, [failed](SPEED-02-red.txt) on all five reveals. [Baseline](re-b.jsonl) measured 80 ms to Open in source and 15 ms to Hard. The checker's early-read simulation in [review.cjs](review.cjs) reached the link in [29 ms in a single probe](re-sim.jsonl). A [second in-page probe](re-conflict.jsonl) showed the link with the manual hold still armed and no held command. These are simulated reads, with no production fix or green result.

**Why no change.** `src/Review.tsx`'s `Session.loadPassage` requests `show` at reveal. The proposed change would issue it while answering. `e2e/harness.ts`'s `startReview` waits for the question. After that wait, `e2e/journeys/review-answer.ts:262` and `review-edit.ts:600,664` hold the next `show` to test late loading around ratings, Edit and key points. `review-undo.ts:560` injects the deleted-source failure at the same point. The mock checks holds and failures at invocation. An earlier read bypasses them. These journeys would need to arm the same checks before opening Review. I stopped this finding under the instruction to leave existing tests alone. No product or journey file changed for this ID.

**Least certain.** Memory cost on a book and correctness after source edits remain unverified. The simulation only establishes the wait and test conflict.

## Confirm Choose skills [SPEED-09] · Fixed

**Change.** `src/ReviewPick.tsx`, `ReviewPick` asks for settings alongside plans and the opening queue on Mac if today's check-in remains possible. `src/ReviewCheckIn.tsx`, `ReviewCheckIn` passes the live check-in through to `src/try-asked.ts`, `asksPlans`. Only that check uses `orAhead`. Ten minutes and phone reads keep their timing. A failed or stale read falls back to a live read while the check-in is still open. The existing picker cleanup and freshness checks cover cancellation, goal changes, wake, expiry and midnight. The real session still waits for the check-in.

**Proof.** [review-check.cjs](review-check.cjs) test “Choose skills reuses the plan preference at confirmation” saw five late settings calls, then zero. [Red](SPEED-09-red.txt) → [green](SPEED-09-green.txt). In `test/try-asked.test.ts`, “only the check-in uses the picker’s plan preference, once, while it is current” saw three reads where two were expected, then passed. “a late failure after leaving the check-in never requests fresh settings” saw two reads instead of one, then passed. I added that guard after [Esc woke the library and retried a cancelled read](SPEED-09-cancel-red.txt). [Ten page scenarios passed](checkin.txt), including an older settings reply, opt-out, picker cancellation and direct entry, a failed read, an earlier check-in today, a recent write-up, blur, Skip, Esc and the opt-out button. Only displayed questions counted. [129 related tests passed](review-tests-final.txt).

With the picker open at least 650 ms, the [original](re-b.jsonl) and [initial change](re-a.jsonl) measured 149 → 100 ms. The opening exercise changed before the final measurement, so I paired the [final build](re-f.jsonl) with a [new baseline](re-b2.jsonl) on the same exercise in reverse order. The comparison is 138 → 90 ms. Each confirmation started one session.

**Screen.** Picker [light before](picker-light-before2.png) / [after](picker-light-mac09final.png), [dark before](picker-dark-before2.png) / [after](picker-dark-mac09final.png). Question [light before](question-light-before2.png) / [after](question-light-mac09final.png), [dark before](question-dark-before2.png) / [after](question-dark-mac09final.png).

**Least certain.** Confirming immediately may leave little time to overlap the read. Goal change and Undo used the same two command directions in a headless test. The page's opt-out write was stubbed to avoid changing the scratch preference.

## Verification

I used the existing WebKit connection, one context at a time. The Mac page loaded the original bundle for baselines. I injected the changed Vite JavaScript with a Playwright response override for the after runs. The iPhone development page served the changed modules, verified in the intercepted Reader script. The probes are CommonJS scripts run from the root. For example, build the Mac scripts with `bun run --cwd apps/desktop build --outDir ../../codex-out/fix-speed/mac09final`, then use `MAC_BUILD=mac09final node codex-out/fix-speed/review.cjs fresh.jsonl`. Use a fresh filename for each run. Local build directories were removed after measurement.

I inspected light and dark renders, including reduced motion. No styles or controls changed. No server or browser was launched. No e2e suite, bench, simulator, physical device or live AI grading was run. The new journey was typechecked only. The Impeccable context command was blocked by the sandbox's network allowlist, so I used the local product and design files.

- [Mac build](build09final.txt) passed with bundle-size and dynamic-import warnings.
- [Typecheck](typecheck.txt) passed.
- [Lint](lint.txt) passed.
- [Full test log](tests.txt) for `bun test --parallel=2` is incomplete. It logged 4,166 passes and six failures before the sandbox terminated the command for blocked network access to `www.youtube.com`. No final Bun summary was printed. Both Cloudflare runtime setups timed out after Wrangler rejected Node 22.15.0 (requires 22.19.0 or newer). Two screenshot recognition tests failed in `packages/core/test/intake.test.ts`, one missing the helper's first-band output and one reporting a failed macOS `sysctlbyname` call. Two tests in `packages/core/test/sync-watch.test.ts` timed out at 30 seconds. They await a filesystem event in setup and the log does not confirm the underlying cause. I left these unrelated areas alone. No skips or reruns.
