# Returner — returning after gaps

I used the supplied release Mac app in connected WebKit at 1280×800 with 2× screenshots, against the assigned scratch seed. Sessions were on December 1, 4, 14, 15 and 16, advancing every intervening morning separately without learning. Covered returning Home, a source left halfway through, same-day and next-day interruptions, a ten-day quick-to-main draft recovery, real Explain checks, the missed exercise’s return, daily new limits, a five-minute session and sessions beyond the ten-minute goal. **No new twice-reproduced defect or confirmed regression was found.** The seed began with eight exercises and grew through real background enrichment; it did not sustain a large due backlog. Skipped iPhone, native app quit/shortcut behavior, imports, injected failures, undo and visual taste. All scripts and evidence are in this folder; tracked repository files were unchanged.

## Findings, most severe first

None met the reporting threshold. The repeated cost was real AI waiting, with a visible checking state. Ordinary presses and the longer end animation are recorded in [log.md](log.md) and [felt-slow.md](felt-slow.md); they are not mislabeled as data loss or unresponsive UI. The 100 ms Leave observations happened twice, but the close control disappeared and the session ended normally in under a second in the directly timed runs. The later tally delay was visible animation.

## Known rows seen again

No fixed row was confirmed to recur. F739’s page-date fix held across all sixteen mornings. F1026’s reading-position fix held across both gaps (429 px then 428 px). The specified known open rows were not refiled. The confidence-choice detour and restoring an old draft were explicit, functioning states.

## Checks against saved files

- **19/19 rating writes** have one distinct saved card/timestamp and the selected value. No replay of an unfinished draft created a rating. No Undo was attempted.
- **42/42 captured Today replies** match saved active_ms and new_today at the request time. These checks use the canonical review logs, not the ring text.
- **16/16 morning due totals** match the saved cards and replayed history, including the open quick session’s owed retry on Day 5. See [home-audit.json](home-audit.json). Main return-day totals were 7, 10, 12, 5 and 3.
- **8/8 captured queues** match queue.ts ordering with full-precision replayed retrievability, topic interleaving, opener/pacing and retry placement. **16/16 dated queue entries** match replayed due dates. This verifies the returned candidate order; it is not a large-backlog stress test. See [audit.json](audit.json), [audit.cjs](audit.cjs), and [build-domain.cjs](build-domain.cjs).
- Day 1’s opening queue put the first new item fifth after four due items. Across rated work, new shares were 0/3, 0/3, 5/7, 4/4 and 2/2. Day 14 had only two due items; Days 15–16 began with none. New material filled the remaining queue as study.ts specifies, so these higher shares do not demonstrate a one-in-five defect.
- The five-new limit was selected **after** five new ratings on Day 14. Home then withheld further new exercises and explained why. Day 15 reset new_today to zero and offered five; Day 16 reset again. This is a boundary/reset check, not ten first-time ratings under the original ten-new setting.
- The hypercorrection miss was saved December 1 at 08:04:54, due December 2 at that time. It remained available after the gap, was missed again in the Day 4 quick quiz, and returned as the second Day 14 question. Good then scheduled December 16 at **08:07:00.477**. It became due during the final session, explaining the final Home hint’s two items instead of one.
- **5/5 completed nonempty session receipts** match independently counted reviews, memories kept and rounded capped stability gains. Interrupted sessions have saved ratings without a completed receipt; no completed-ending claim is made for them.
- The short Day 4 session stored **5:11.377**, two kept, +30 days. The Day 16 short ending independently showed **5 minutes**, two kept, +5 days for **5:43.310**. [Short end](d16-end-settled.png).
- Day 14 stored **21:00**, seven kept, +35 days. Its four-second screenshot is an intermediate animation frame, not final visual proof. Day 15 independently verifies the finished bonus lap: **12 displayed minutes** for **11:30.305**, four kept, +9 days. This agrees with Ring.tsx rounding after the goal and Lap.tsx’s bonus dots. [Settled bonus end](d15-long-end-settled.png).
- Continue reading retained the same passage across both gaps. Same-day close/reopen kept an exact answer; next-day reopen kept the unfinished FSRS sentence; older drafts remained recoverable with Restore, including the quick quiz’s draft ten days later. [Same-day](d1-resumed.png), [after three days](d4-explain-grade-done.png), [after ten days](d14-fsrs.png), [next-day sentence](d15-resume-first.png).
- Home reset the ring and goal each day, offered Two minutes is plenty today after absence, and showed no missed-day number, reprimand or streak. An end line such as “10 days gone and you still had it” describes time since that exercise’s last review and matches its receipt; it is not a count of missed study days.

## Where the minutes went

Review values are **credited app time**, including forward-only simulated thinking and the three-minute per-exercise cap. They are not human stopwatch minutes. AI waits overlap review time and are not additive. Reading and test-orchestration time were not separately measured.

| Day | Review credit | Reading | Adding | Waiting | Lost/repeated |
|---|---|---|---:|---|---|
| 1 (2026-12-01) | 5:11.219; 3 ratings, 0 new | Passage reading/resume; not separately timed | 0 | No grading | No observed lost rating or draft; recovery effort above |
| 4 (2026-12-04) | 5:53.021; 3 ratings, 0 new | Passage reading/resume; not separately timed | 0 | 7.424 s grade execution* | No observed lost rating or draft; recovery effort above |
| 14 (2026-12-14) | 21:00.000; 7 ratings, 5 new | Passage reading/resume; not separately timed | 0 | 17.271 s grade execution* | No observed lost rating or draft; recovery effort above |
| 15 (2026-12-15) | 11:30.305; 4 ratings, 4 new | No separate reading block | 0 | 19.763 s grade execution* | No observed lost rating or draft; recovery effort above |
| 16 (2026-12-16) | 5:43.310; 2 ratings, 2 new | No separate reading block | 0 | 17.772 s grade execution* | No observed lost rating or draft; recovery effort above |
| 2–3, 5–13 | 0 | None; morning reload only | 0 | Each reload 0.295–0.454 s | None observed |

*Grade execution is reconstructed consistently from the page’s request timestamp to the saved AI usage-completion timestamp. It excludes network return/render overhead; the UI waits below are the direct measurements. Day 4 total includes the 41.644-second quick rating. No new source was added manually; background enrichment produced new exercises from the seed.

## Felt slow

| Day | Action | Measured wait |
|---|---|---:|
| 15 | Explain: deck-level difficulty | 10,438 ms |
| 16 | Explain: causally ordered scenes | 10,161 ms |
| 15 | Explain: different FSRS dates | 9,618 ms |
| 14 | Explain: revise the tutorial | 8,961 ms |
| 14 | Explain: compare delayed recall | 8,607 ms, bridge clock |
| 16 | Explain: establish the routine | 7,929 ms |
| 15 | Leave → all end tallies settled | 5,248 ms, includes capture and 1 s allowance |
| 16 | Leave → all end tallies settled | 4,653 ms, includes capture and 1 s allowance |

[Every measured wait, slowest first](felt-slow.md) includes all 73 observations. Day 4’s full AI wait was not directly timed; its reconstructed execution time was 7,424 ms. The 39–59 ms Check rows in the raw ledger measure the answer/checking state, **not** completion of an AI check. No repeated blank wait over one second was demonstrated.

## What passed

- Forward-only day movement reached the CLI and reset daily progress and new-exercise counts.
- Queue order, scheduled return dates and morning due totals matched canonical files.
- Saved ratings survived same-day and next-day page closure without duplicates.
- Drafts survived in the main window and across the quick-to-main gap.
- Continue reading restored the saved passage after both absences.
- Real grading showed a pending state and left the final rating to the learner.
- Review continued beyond the goal; short and bonus-lap endings matched saved totals.
- Final Home’s two-due hint matched the newly arrived scheduled review plus one unseen exercise.
- Owned pages/context were closed; the shared WebKit and supplied servers were left running.

## Limits for the next run

The first harness attempt exited with stdin closed before any review; the retained runner used one context and at most two pages. Several selectors assumed a button role where the UI used radio buttons or an accessible name, and the initial quick-open event fired before its listener. Those tooling timeouts are excluded from findings and timings. Day 14’s final end animation was not captured to completion; Day 15 supplies the settled bonus-lap check instead. The due count was audited from Home’s CLI responses on return days; the visible hover wording was directly checked only on the final day. No live app install, library-file edit, server start/stop, Git commit or push was performed.
