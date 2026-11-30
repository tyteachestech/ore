# Returner — back after twelve days

Ran December 12–14, 2026, in the supplied release Mac page and December 13 on the separate iPhone page, with forward-only `setSystemTime`, real CLI writes through the app, touch taps on phone, and 2× screenshots. Covered a 20-minute Mac review block, missed-exercise retry, daily resets, short phone/Mac sessions, returning to reading and a saved note, finding existing highlights, skill archive/Undo and a failed archive. **One S3 finding; no observed lost saved data or blocked review loop.** The supplied “big” seed has 238 sources and initially 288 exercises, with no long book: its largest `doc.md` is 4,350 bytes. The selected unfinished EPUB had highlights but no saved halfway position or note. Tested a newly established place/note across subsequent visits instead. Skipped imports, Explain/tutor grading, long-book behavior, native iPhone keyboard/lifecycle, and true device sync. This was a compressed learner simulation with advanced thinking time, not twenty stopwatch minutes of human study.

## Findings

### R1. The Highlights count opens a panel with the highlights still hidden

**S3 · Mac · reproduced 2/2, including reload/reopen.** Finding my earlier passages required an extra click on both attempts. No annotations were lost.

1. From a fresh Mac page, open **Why implementation intentions matters more than you think** from Continue reading. On a different library, use any source with ordinary highlights and leave the Highlights group folded; it is folded by default.
2. Select **Source note**, then click the top-bar **2 Highlights** count.
3. Observe the selected Collected tab: **Key points** are shown, while **Highlights → 2** stays folded and neither highlight row is visible.
4. Click the lower **Highlights** heading to reveal the passages.
5. Fold it again, select Source note, reload, reopen the source from Home, and repeat step 2.

**Expected:** the category-specific count reveals its named passages, expanding that group when necessary. **Actual:** it only opens Collected and preserves the folded Highlights group. This is a small violation of the “one click opens what it shows” rule, with a concrete extra action during the return-to-reading task.

**Cost:** one additional press per attempt, plus unmeasured scanning. The second chip action took **402 ms**; the measured expansion action took **21 ms**. Those are action-completion timings, not proof of a blank screen for that duration.

**Evidence:** [first hidden list](d2-highlights.png), [expanded list](d2-highlights-expanded.png), [repeat after reload](d2-highlights-repeat.png). Repeat DOM check: `aria-expanded="false"`, zero `.cp-row.keep` rows.

**Suspected cause, supported by inspection:** `apps/desktop/src/Collected.tsx:150` passes the selected category to `onOpen(i)`, but `apps/desktop/src/Reader.tsx:3880–3883` ignores it and only opens the Collected side panel. `apps/desktop/src/Collected.tsx:196` defaults the ordinary-highlight group to shut. No matching row was found in the existing findings registry. No fix or registry edit was made.

## Known rows seen come back

No fixed row was confirmed to recur. The named exclusions were not refiled. F739's page-clock propagation worked: every new Mac rating has the intended December date and Home resets correctly. The exact early-reader condition in F956 was not tested on a long book.

## Daily accounting and queue checks

| Day/device | Ratings | Saved review time | Start → final due/eligible | End receipt |
|---|---:|---:|---:|---|
| Dec 12 Mac | 10 | 20:38.503 | 183 → 174 | 8 kept, +62 memory days; screen rounds to 21 min after the goal and +2 months |
| Dec 13 phone | 3 | 3:44.242 | 185 → 182, reconstructed from its files | 3 kept, +39 memory days; screen shows 3 min |
| Dec 13 Mac | 3 | 3:05.965 | 177 → 175 | 2 kept, +48 memory days |
| Dec 14 Mac | 3 | 3:01.306 | 175 → 174 | 2 kept, +10 memory days |

- **25/25 captured Mac Today replies** match the independently summed effective review records at the request time. New-exercise counts reset to zero each morning; Day 1 reviewed one new exercise. The ten-new daily limit was not saturated.
- **All 16 Mac ratings and 3 phone ratings** have their chosen values and dates in their respective canonical logs. The phone's saved files are the IndexedDB entries captured in [phone-files.json](phone-files.json), not its unchanged disk seed.
- **All seven captured Mac queues** match `queue.ts` ordering when reconstructed with full-precision retrievability from replaying the saved reviews. Every queued due date matches that replay; none is future-due without a relearn exception. Initial comparisons using the CLI's rounded four-decimal retrievability produced near-tie differences; full precision resolved all of them. See [queue-verification.json](queue-verification.json) and [verify-queue.cjs](verify-queue.cjs).
- Checked priority weighting, the likely-recall opener, pacing, topic grouping/interleaving and one-new-in-five placement against `packages/core/src/queue.ts` and `packages/core/src/study.ts`. Background enrichment added topic labels during the run; queue verification uses each captured response's metadata, not assumed unchanged seed topics. All observed review exercises were Facts; no separate definition/concept-block journey is claimed.
- Day 1's first Again returned as the fifth rating, after exactly three intervening exercises. Its retry displaced the first New to the sixth rating. The retry was explicitly rated Good; it was not automatically credited.
- Day 3’s final due count is 174, not simply 175 minus its two Good ratings: the Day 2 miss became due at 08:03:24 during the session. This is time-based eligibility, not an extra lost rating.
- After the Day 1 goal, review continued. The end screen counted today's work, not the remaining 174-exercise backlog. Home reset to zero on Days 2 and 3 while retaining the preceding days' records.
- On Day 3, archiving Piano changed the queue **175 → 172**. Its three Piano-only exercise IDs vanished. `01M8Q01T590REY5T7PMA3BVV6C` remained because its saved skills are **AI and Piano**, as D173 requires. Undo restored **175** and the exact original ID order. Saved YAML confirms archive and restore; see [skills-archived.yaml](skills-archived.yaml) and [skills-restored.yaml](skills-restored.yaml). A deliberately failed archive showed its error and retained Piano.

The phone and Mac **did not agree on history or due work**, as expected from this test's isolated copies. The phone did not contain Day 1's Mac ratings; its first three exercises matched the phone seed's replayed queue, whereas the Mac began Day 2 with a different exercise. After the phone's three ratings, the Mac still correctly showed zero minutes for its own Day 2. This demonstrates separate local correctness, **not successful synchronization or a sync defect**. A real shared-library handoff remains untested. [Phone audit](phone-verification.json) · [Mac audit](audit.json).

## What passed

- Home after twelve days offered “Two minutes is plenty today,” a two-minute option and Start review, without presenting the backlog as a debt to clear.
- Start review led through the skill picker into usable exercises; manual ratings stayed under learner control.
- The missed exercise returned after three intervening reviews, and review continued beyond the goal.
- Session receipts and daily minutes matched the saved ratings; reading did not add review credit.
- The phone completed three Fact reviews without AI and retained them in IndexedDB.
- The Day 1 source note survived Day 2 reopening and Day 3 reopening unchanged.
- A reading position established on Day 2 reopened at 992 px versus 993 px before leaving, and remained 992 px on Day 3.
- Existing highlights were visible in the text and accessible through the expanded Collected list; their saved records remained intact.
- Piano-only exercises left the queue on archive and returned on Undo; the shared AI/Piano exercise remained correctly eligible.
- An injected archive write failure showed “Returner simulated write failure” and kept the skill available.

## Where the minutes went

Review figures are saved app credit, including deliberate 120-second Day 1 and 60-second later forward clock advances. Per-exercise credit is capped at three minutes (`study.ts:142–145`). Reading dwell, scanning and test orchestration were not continuously clocked, so no invented reading/lost totals are supplied. Waiting below is the sum of measured action-to-endpoint durations, including successful transitions and repeat checks; it is not all avoidable delay, and is not additive to credited review time.

| Day | Review | Reading | Adding | Measured action endpoints | Lost/repeated effort |
|---|---|---|---|---:|---|
| 1 | Mac 20:38.503 | Opened unfinished EPUB, inspected existing highlights, wrote source note; dwell unmeasured | None | 7.767 s | No saved work lost. Intended preexisting halfway-book setup absent |
| 2 | Phone 3:44.242; Mac 3:05.965 | Reopened note, established/reopened reading position, found highlights | None | 6.493 s | Two extra Highlights expansion presses across original/reproduction; scanning unmeasured |
| 3 | Mac 3:01.306 | Rechecked saved note/place; archived and restored Piano | None | 6.917 s | No saved work lost; injected failure was deliberate |

The first attempt to click a folded, hover-only outline used a DOM-visible button beneath the reader and timed out. Hovering the visible outline rail then worked. This was an automation mistake, not a reproduced learner bug. Likewise, an initial Check probe waited for a Show answer button even though the answer and ratings were already visible; its timeout is excluded from product timings. The initial harness required restart, so the ledger retains three explicitly measured Day 1 opens rather than pretending they were one uninterrupted visit.

## Felt slow

All 64 recorded UI measurements appear below, slowest first. Timed with Node `performance.now()` immediately around the action and, where provided, its usable endpoint. They include Playwright dispatch/locator overhead; they are not frame-profile measurements. The slowest repeated action was opening Review on Day 3, **1.378–1.413 s**. No twice-confirmed >1-second blank state or >100-ms absence of initial feedback was established; endpoint duration alone cannot prove either. The log keeps these waits without promoting them to additional findings.

| Day | Action / endpoint | ms |
|---|---|---:|
| 3 | Review: Day 3 queue check | 1,413 |
| 3 | Review: Day 3 queue check | 1,379 |
| 3 | Review: Day 3 queue check | 1,378 |
| 2 | Open: iPhone Day 2 | 1,145 |
| 1 | Open: twelve-day return | 949 |
| 2 | Review: Mac Day 2 start | 906 |
| 1 | Review: picker Start to first exercise | 871 |
| 2 | Close: Day 2 end | 815 |
| 1 | Close: Esc to end screen | 806 |
| 3 | Close: Day 3 end | 803 |
| 3 | Review: Mac Good 0 | 509 |
| 1 | Open: twelve-day return | 498 |
| 3 | Open: Mac Day 3 | 481 |
| 1 | Open: twelve-day return | 448 |
| 3 | Review: Mac Good 1 | 414 |
| 2 | Read: Highlights chip repeat | 402 |
| 2 | Open: Mac Day 2 | 380 |
| 2 | Read: outline Why it works | 370 |
| 1 | Review: Good to next exercise 8 | 324 |
| 1 | Review: Good to next exercise 3 | 320 |
| 1 | Review: Good to next exercise 6 | 316 |
| 1 | Review: Good to next exercise 9 | 316 |
| 1 | Review: Good to next exercise 7 | 315 |
| 2 | Review: Mac Good 1 | 315 |
| 1 | Review: Good to next exercise 5 | 313 |
| 1 | Review: Good to next exercise 10 | 311 |
| 2 | Review: Mac Again 2 | 306 |
| 1 | Review: Again to next exercise | 288 |
| 1 | Read: reopen unfinished EPUB | 281 |
| 1 | Review: Hard to next exercise 4 | 277 |
| 2 | Review: Mac Good 0 | 252 |
| 2 | Read: reopen saved reading position | 252 |
| 2 | Review: iPhone picker to exercise | 213 |
| 3 | Review: Mac Again 2 | 201 |
| 1 | Review: Good to next exercise 2 | 177 |
| 2 | Close: phone Leave to end | 142 |
| 2 | Review: phone Good to next 0 | 128 |
| 2 | Review: phone Good to next 2 | 128 |
| 2 | Review: phone Good to next 1 | 123 |
| 3 | Read/manage: Archive Piano | 112 |
| 2 | Review: iPhone Start picker | 102 |
| 1 | Review: Start review to picker | 100 |
| 2 | Review: phone Check 0 | 90 |
| 1 | Close: Done to Home | 89 |
| 2 | Review: phone Check 1 | 86 |
| 1 | Review: Check 4 | 83 |
| 2 | Review: Mac Day 2 Check 2 | 82 |
| 1 | Review: Check 2 | 81 |
| 1 | Review: Check 7 | 80 |
| 1 | Review: Check 10 | 80 |
| 2 | Review: Mac Day 2 Check 0 | 80 |
| 1 | Review: Check 5 | 79 |
| 1 | Review: Check 9 | 79 |
| 2 | Review: phone Check 2 | 79 |
| 1 | Review: Check 8 | 78 |
| 2 | Review: Mac Day 2 Check 1 | 76 |
| 1 | Review: Check 3 | 75 |
| 1 | Review: Check 6 | 74 |
| 3 | Review: Mac Day 3 Check 0 | 71 |
| 3 | Review: Mac Day 3 Check 2 | 62 |
| 1 | Review: reveal answer after absence | 59 |
| 3 | Review: Mac Day 3 Check 1 | 53 |
| 3 | Read/manage: Undo Archive Piano | 41 |
| 2 | Read: extra Highlights expansion | 21 |

## Evidence, limits and cleanup

- [Chronological log](log.md), [raw timings](timings.jsonl), [bridge requests and replies](bridge.jsonl), [rating actions](answers.jsonl), [phone rating actions](phone-answers.jsonl), and the audit scripts are in this folder. The very first Again is captured in the bridge and saved audit, before the answer-action ledger begins.
- No source, test, findings-registry or other tracked repository file was changed. No commit was made. Final `git status --short` was empty. Inspection HEAD: `bf3a5e200604e67848ca59b4981990cbeaa9b6ae`; the served build's hash was not independently established.
- All direct filesystem writes stayed in `codex-out/returner`. Library writes came through the app. The live library, installed app and other testers' ports/folders were not operated.
- No server or browser was launched or stopped. The initial non-TTY harness left an idle connection after its input closed; it was terminated through its own exec session at cleanup, with its disappearance verified. That left a temporary second owned context during later work, exceeding the one-context preference; at most two owned pages existed. Subsequent Mac/phone work used one active page/context at a time, closed before switching. The active context and connection and both harness sessions were closed at completion.
- The long-book and real-sync parts of the requested scenario remain unvalidated because of the supplied seed and isolated phone copy. The source note and reading-position checks demonstrate newly saved continuity, not restoration of a preexisting twelve-day-old bookmark.
