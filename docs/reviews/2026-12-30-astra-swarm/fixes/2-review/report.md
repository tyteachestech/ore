# Review, Tries and memory · Astra fix review

All ten assigned findings reproduced and were fixed in the worktree based on `9898cc360`. None skipped. The memory line covers the duplicate [MOTION-04] with one change [DAY-17]. No commit. The runner's port change in `apps/desktop/scripts/sweep.ts` is untouched.

## Checks

- `bun run typecheck` passed, exit 0. [Log](typecheck.txt)
- `bun run lint` passed, exit 0. [Log](lint.txt)
- `bun test --parallel=2` **did not complete**. The [partial log](full-test.txt) contains 4,145 pass lines and six failures. The sandbox stopped the command with `Network access to "www.youtube.com" was blocked: domain is not on the allowlist for the current sandbox mode.` The last completed case was in `packages/core/test/courses.test.ts`, immediately before the video-lesson case. There was no final Bun summary.
- Two Cloudflare setups reported that Wrangler needs Node ≥22.19.0 and found 22.15.0. Two OCR cases reported a missing `ocr.first` file and an EPERM creating the Mac helper cache, respectively. Two `sync-watch.test.ts` cases timed out at 30 seconds. The watcher tests wait for a first file event in their shared setup. I could not confirm why it did not arrive. None of these failures were in the changed files. I did not retry, skip or change those tests.
- Every new regression passed in its targeted run. The full run also logged the new desktop cases passing before the interruption. The archived-only case passed in its targeted core run. The desktop build passed and `git diff --check` was clean.

I added new test cases only. Each link below goes to the actual failing run and then the passing files, in batch order. Counts include the related tests in that run. The desktop paths below start in `apps/desktop/`. All commands ran from the repository root. No journeys, benchmarks, new servers or new browsers. I kept the evidence here outside git.

I used the supplied big library and connected WebKit, one page at a time. The Mac captures use 1280 × 800 at 2×. For the after checks [the injection script](inject.cjs) routes only the page's JavaScript to [a separate Vite build](build.txt), keeping the original server, CSS and bridge. The served iPhone page loads the changed modules directly at 390 × 844 with touch, at 2×. I used page scripts for seed data and delayed answers. I inspected the rendered screenshots in light, dark and Reduce Motion. Three-column sheets are in that order. Some stills switch the media preference on the open view. The rating tests enable Reduce Motion before pressing.

[Mac before](before.png) · [Mac guided sessions](guided.png) · [Mac Review and Home](review.png) · [iPhone notes and recap](phone-notes.png) · [iPhone Review](phone-view.png) · [Phone notes log](phone-notes.txt) · [Phone review log](phone-review.txt)

## Ten minutes skips a question already answered in Review [DAY-09] · Fixed

Review recorded the plan ID on “Not yet”, but the guided strip still offered that plan. The running session now filters the pending step using the shared eligibility check, rechecks it on entry and follows day changes. The form already on screen survives its own mark.

- **Files** — `src/skill/recall-run.tsx` (`useSkillRecall`, `tenTo`), `src/try-asked.ts` (`useAskable`), `test/forge.test.tsx` (new `guided` setup shared with the next two cases).
- **Test** — “Ten minutes drops a pending try when Review asks it during recall”. [Red](DAY-09-red.txt) still contained “Your try” and “Step 1 of 4”. [Green](DAY-09-green.txt) 36 pass, 0 fail.
- **Measured** — [before](DAY-09-proof.txt) one extra offer after Not yet, [after](again-after.txt) zero for the same AI plan. [Before](again-light-returned.png) · [after](after-again-returned-light.png). The after script filtered the plans supplied to Review to the original AI plan because another plan had reached the separate habit question. On iPhone I called the loaded module's `markAsked` while the sheet was open. The strip changed from four to three steps and kept focus in the field.
- **Least certain** — The phone check exercised the shared record directly. The complete trip out to Review and back ran on Mac.

## Choosing another note section ends the guided session [DAY-13] · Fixed

An explicit fresh start cleared the held session but left the mounted guided session in front. It now clears that session and its reading phase without invoking Stop's focus return. Ordinary navigation still keeps the held session.

- **Files** — `src/skill/recall-run.tsx` (`fresh` in `useSkillRecall`), `test/forge.test.tsx` (`guided`).
- **Test** — “choosing a note section replaces Ten minutes even while its page stays mounted”. [Red](DAY-13-red.txt) expected Counterexamples and saw Retrieval. [Green](DAY-13-green.txt) 37 pass, 0 fail.
- **Measured** — [before](DAY-13-proof.txt) one recall still open after Esc, [after](switch-after.txt) zero. [Before](switch-light-picked.png) · [chosen section](after-switch-picked-light.png) · [focus after Esc](after-switch-escape-light.png). On the phone, Close removed the sheet and focus returned to the second section's Recall control.
- **Least certain** — The phone sheet covers the section picker, so I checked selecting and dismissing the section there and reproduced the hidden live session on Mac.

## Recap tracks the use through Undo and Redo [DAY-16] · Fixed

The recap previously filled in only on successful save. The same undoable change now shows or removes that use, preserving the rest of the recap. An in-memory identity separates uses and runs even when the reflections are identical or empty.

- **Files** — `src/Forge.tsx` (`useTries.did`), `src/PartRecall.tsx` (`RecallRun`, `newRun`), `src/skill/recall-run.tsx` (the guided `Did.onSave`), `test/forge.test.tsx` (`guided`).
- **Test** — “the recap follows Undo and Redo of its own use, even without a reflection”. [Red](DAY-16-red.txt) still said “Logged a use of your try”. [Green](DAY-16-green.txt) 42 pass, 0 fail, including Undo and Redo during a later run.
- **Measured** — [before](DAY-16-proof.txt) uses on disk went 1 → 0 → 1 → 0 and the claim stayed after Undo. [After](recap-after.txt) 3 → 2 → 3 → 2 with two prior uses left alone. [Before](recap-dark-undo.png) · [Undo](after-recap-undo-dark.png) · [Redo](after-recap-redo-dark.png).
- **Least certain** — I saw the saved recap on the phone and checked the history with Mac keys and headless tests. Native shake and three-finger Undo were unavailable.

## A second recovery stays above the miss [DAY-17, also MOTION-04] · Fixed

The minimum lift used to depend on the previous visible dot being a miss. While the gap held is below the previous best, the drawing now keeps the existing miss height plus the existing lift. The previous best is already present on each step. No changes to FSRS, stored gaps, slopes or forecasts.

- **Files** — `src/memory.ts` (`heightsOf`), `test/moment.test.ts`.
- **Test** — “successive recoveries stay above the miss even when it falls outside the memory line”. [Red](DAY-17-red.txt) expected 0.53 and received 0.2691456755. [Green](DAY-17-green.txt) 13 pass, 0 fail. Both Hard and Good are covered.
- **Measured** — [before](DAY-17-proof.txt) the eight- and four-point views showed 0.53 → 0.269, the two-point view 0.216 → 0.269. [After](DAY-17-steps-after.txt) all three show 0.53 → 0.53 for gaps of one and three days. On the [rendered chip](memory-pair.png), the [last SVG y](DAY-17-WebKit.txt) changed from 18.62 to [13.4](memory-after.txt), above the miss at 15. The label remains “+3 days”.
- **Least certain** — The chip uses controlled history and a simulated review answer. The small change in gap earns no additional height until the line clears the recovery minimum.

## Review refreshes rating dates after midnight [DAY-19] · Fixed

The screen was computing relative labels from yesterday's forecast. The session now associates the forecast with its read day and exercise, drops the prefetch on rollover, and refreshes stale forecasts with the existing review read. The date stays hidden until a current result arrives. The original answer, review count for the other-device check, phase, focus and clock stay in place. The same check runs for restored turns.

- **Files** — `src/review-session.ts` (`ReviewSession.begin`, `dayChanged`, `load`, `forecast`, `refreshForecast`), `src/Review.tsx` (`Session` day effect, `rate`, `rateRow`), `test/review-session.test.ts`.
- **Tests** — “midnight drops yesterday's prefetched rating dates (Review)” and “(quick quiz)”, plus “a new day's forecast belongs only to the same turn, including after undoing Later”. [Red](DAY-19-red.txt) returned a pending prefetch twice and the new forecast method was absent. [Green](DAY-19-green.txt) 121 pass, 0 fail. The last case resolves two reads for the same ID out of order across the spring clock change.
- **Measured** — [before](DAY-19-proof.txt), at 00:01 on Jan 15, Again said today and saved Jan 16. [After](night-after.txt), at 00:01 on Jan 20, Again said tomorrow and saved Jan 21. [Before](night-light-forecast.png) · [after](after-night-forecast-light.png). On [overnight return](sleep-after.txt) the draft survived and the Mar 22 label matched the save. The iPhone preview also matched the fresh review read for Mar 17.
- **Least certain** — Quick quiz and late replies were tested headlessly. A failed refresh leaves the date off that turn until another refresh. Ratings still work.

## Home excludes archived-only drafts from tomorrow's count [DAY-21] · Fixed

The unseen count now uses the same archived-only exclusion as normal review before subtracting today's drafts. The full exercise total and explicit source review still include them.

- **Files** — `packages/core/src/today.ts` (`progress`), `packages/core/test/today.test.ts`.
- **Test** — “Home and Review exclude archived-only drafts from tomorrow's count until unarchived”. [Red](DAY-21-red.txt) expected `new_waiting: 0` and got 1. [Green](DAY-21-green.txt) 127 pass, 0 fail. Includes unfiled and mixed skills, zero and one per day, explicit source review and unarchiving.
- **Measured** — [before](DAY-21-proof.txt) due 0 and waiting 1 on all three days. [After](DAY-21-after.txt) due 0 and waiting 0 on all three, then due 1 after restoring the skill. [Home before](archive-light-home.png) · [Home after](after-archive-home-light.png).
- **Least certain** — I fed the actual isolated Today result to the big Mac Home page. I verified the shared totals in core rather than archiving the phone's whole backlog.

## Review shows the previous reflection before Yes [DAY-24] · Fixed

Review now uses the same “Last time” line as the reflection form, once per phase, skipping blank reflections. The habit question stays separate. Seeing the line writes nothing. Yes still records a use immediately.

- **Files** — `src/Forge.tsx` (`lastTime`, extracted from `Did`), `src/ReviewCheckIn.tsx` (`Question`), `test/forge.test.tsx` (new `checkIn` setup shared with [MOTION-08]).
- **Test** — “Review shows the last nonblank reflection once before Yes and once while reflecting”. [Red](DAY-24-red.txt) expected one line and found none. [Green](DAY-24-green.txt) 36 pass, 0 fail.
- **Measured** — [before](DAY-24-proof.txt) the line appeared only after uses rose from 1 to 2. [After](yes-after.txt) the previous words were visible at 2 uses and once more at 3. [Before](again-light-asked.png) · [same plan after](after-again-asked-light.png) · [after Yes](after-yes-after-dark.png). [On the iPhone](after-phone-prior-dark.png) a long reflection wrapped with all three choices visible at 52 px each.
- **Least certain** — I checked regular phone text at 390 px. I did not exercise the largest native Dynamic Type sizes.

## The end header gives one accessible reading [DAY-23] · Fixed

Only the end header passes the existing null label to the ring. The heading already gives the correct partial minute. No visual change to the arc or the other rings.

- **Files** — `src/EndScreen.tsx` (`EndScreen`), `test/end-screen.test.tsx`.
- **Test** — “the end header announces a partial minute once, through the heading alone”. [Red](DAY-23-red.txt) found zero hidden rings. [Green](DAY-23-green.txt) 29 pass, 0 fail.
- **Measured** — [before](DAY-23-proof.txt) the accessible tree had both an image saying “0 of 10 minutes today” and a heading saying “<1 of 10 min”. [After](end-after.txt) only the heading remained. [Before](end-light-under.png) · [after](after-end-under-light.png). The phone [after midnight](after-phone-end-light.png) retained “today”.
- **Least certain** — I checked WebKit's accessibility tree. I did not listen to native VoiceOver speech.

## A late first-use gem stays off the next exercise [MOTION-08] · Fixed

A reply arriving after the question closed could republish the first-use moment. The check-in now gates that publication on its own mounted question. That suppresses the late sound and status along with the pixels. The write, Undo and Redo remain on the existing path. Other writers and the separate habit confirmation keep their behavior.

- **Files** — `src/Forge.tsx` (`writeUse`), `src/ReviewCheckIn.tsx` (`Question`, `save`), `test/forge.test.tsx` (`checkIn`).
- **Tests** — “a first use saved after leaving the check-in stays saved without a gem over the exercise” and “a first use saved on the check-in earns its gem until Start review”. [Red](MOTION-08-red.txt) the late gem appeared and the timely control passed. [Green](MOTION-08-green.txt) 38 pass, 0 fail.
- **Measured** — [before](plans.png) one late notification per device. It covered [AI on iPhone](MOTION-08-phone-proof.txt) and sat above the [Mac question](MOTION-08-mac-proof.txt). [After](plans-after.png) zero on [iPhone, one use saved](plan-phone-after.txt) and [Mac, input still focused](plan-mac-after.txt). [Timely controls](controls.png) show the phone's [first use](normal-after.txt) clearing on Start review and the [Mac habit](habit-after.txt) carrying through.
- **Least certain** — This uses a held reply. Frequency on a native device is unknown. The phone seed had no eligible plan, so I created one through the page's Ore commands before advancing its clock. The Mac plan and write reply were simulated.

## Reduce Motion keeps the rating dot on its day [MOTION-05] · Fixed

The still path was subtracting a positive landing time from zero. It now draws the selected endpoint without a wave, and animated frames clamp negative elapsed time at zero. No timing, save or scheduler change.

- **Files** — `src/DayLine.tsx` (`RateLine` draw and still path), `test/end-screen.test.tsx` (existing reduced-motion DOM setup).
- **Test** — “Reduce Motion lands the rating dot on its day immediately and lifts it after a failed save”. [Red](MOTION-05-red.txt) expected x/y/radius 0/50/3, got 0/−261.03/9.29 on the test clock. [Green](MOTION-05-green.txt) 102 pass, 0 fail.
- **Measured** — In the held-save [frame strips](rates.png), [Mac before](MOTION-05-mac-proof.txt) y −14,093.57 and [phone before](MOTION-05-phone-proof.txt) y −19,209.09 on a 56-unit line. [Mac after](rate-mac-light-after.txt) and [phone after](rate-phone-light-after.txt) both x 0, y 50, radius 3 in light and dark. The [failed phone save](failure-after.txt) went from y 40 to 50 and back to 40. The [normal animation](normal-dot.png) landed at [50](animated-after.txt) too.
- **Least certain** — Holding the save makes the intermediate state observable. This does not measure ordinary save latency or native frame rate.

## Review limits

The tests and captures cover the assigned paths. I used the supplied WebKit connection only, with no simulator, installation, native gestures or live system audio check. The Impeccable launcher could not reach its download domain, so I used the existing product and design files and inspected the local captures. No changes to file formats, sync, sign-in, FSRS, AI prompts, decisions or the findings ledger.
