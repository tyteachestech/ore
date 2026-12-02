# Reviewer2 — five days of long review

Used the supplied release Mac build and mobile WebKit build on December 1–5, 2026: **65 effective Mac ratings and 16 iPhone ratings**. Day 2 was entirely keyboard-operated; Day 3 was entirely touch-operated, with text entry simulated in tapped fields. Covered long mixed queues, Later, rating and edit history, a corrected Fact second try, real Review Ask replies, one completed real Explain check, quick quiz, daily goals, bonus rings, interrupted/failed writes, and subsequent queues and skill numbers. Thinking intervals were simulated with forward `setSystemTime`; these are not claims of 100 minutes of human study. No imports, diagram encounters, broad visual audit, phone AI, sync, native menu-bar shortcut, or native iPhone gesture certification. The libraries are independent: the Mac had no ratings on the phone-only day. Two confirmed bugs and one repeated UX miss follow. The largest measured waits were real AI waits; no scheduling corruption was found.

## Findings

### 1. Redo restores the goal-closing rating but forgets the goal ending

**S2 · Mac, main review and quick quiz. Quick quiz: 2/2 on fresh pages on separate days; main goal announcement: 1/1 supporting observation.**

1. Open a fresh supplied Mac page on a day with zero review minutes and the default ten-minute goal. For the quick quiz, set `__ORE_LABEL = "quiz"` before the mock script, then emit `quiz-open` after its listeners mount.
2. Rate exercises until a Good rating crosses the goal. The controlled quick sessions used three approximately 165–170-second ratings and a fourth approximately 120-second rating; the exact saved credit was 637,247 ms on Day 4 and 631,318 ms on Day 5. The supplied page clock supplied thinking time without freezing timers.
3. Confirm **Goal met**, then Undo the last rating and Redo it.
4. Wait for the writes and inspect the screen. Day 5 also waited another 1.2 seconds.

**Actual:** the next answerable exercise appears and stays. The quick quiz does not return to its ending, although the redone rating restored the goal credit. On the main review in Day 2, Undo/Redo similarly removed the goal announcement; an additional ordinary rating announced it belatedly. There was no duplicate rating or lost schedule.

**Expected:** Redo should restore the same goal consequence as the original rating: the quick quiz ends at the goal; main review restores its goal announcement and continues.

**Evidence:** [Day 4 original ending](d4-quick-goal.png), [Day 4 after Redo](d4-quick-redo-no-ending.png), [Day 5 original ending](d5-quick-goal.png), [Day 5 after Redo](d5-quick-redo-no-ending.png), [main review after Redo](d2-goal-redo-settled.png). [Compressed command evidence](calls.json.gz) records the rating, undo, redo and Today responses. [Daily audit](audit.json) verifies their schedules and credit.

**Suspected cause:** `apps/desktop/src/review-session.ts:792–798`, `redoRated()`, calls `submit()`, the one-more-win logic and `shortOver()`, but omits the daily-goal handling used by `rate()` around lines 600–635. The two-minute ending has its own redo path; the daily goal does not.

**Suggested fix:** route successful ratings and redone ratings through the same post-save goal handling, including the quick ending and main announcement. Keep the existing one-more-win rule and original rating time.

### 2. Stacked notifications cover Done on the full results screen

**S2 · Mac · 2/2 full-results reproductions; compact no-kept ending passed 1/1.** Failure injection was used to create the prior write error; the obstruction itself is the normal notification layout.

1. From a fresh Mac page at 1280×800, start review and record several successful ratings so the session will show the full results screen. The repeat used four successful Facts, across skills; the original was the long Day 5 session.
2. Before a rating, set `window.__ORE_FAIL = { review: "Test disk temporarily unavailable" }`. Press the intended rating and observe its error. Clear the failure and retry successfully.
3. Undo and Redo the successful rating. Press Esc to end while the error and Rating notifications remain. In the first run the pointer resting on the notification area kept them open; the repeat ended immediately after Redo.
4. Click the center of **Done**, around **(692.6, 731.1)**.

**Actual:** the notifications stand over Done. In the original, Playwright's ordinary click was intercepted for its entire seven-second timeout; a direct coordinate click hit the Undo tooltip and left the ending open. In the fresh full-results repeat, `elementFromPoint` identified the error notification at Done's center and a direct click again left Done visible. **No unintended Undo or data loss occurred.** The compact ending after only an Again rating placed Done around y=489 and was unobstructed, so this is not every ending.

**Expected:** the learner can press Done once to leave, even when a prior change failed or was undone. Notifications must not cover the ending's controls or hold themselves open because the pointer is trying to reach those controls.

**Evidence:** [original settled ending](d5-end-settled.png), [original coordinate-hit before](d5-end-done-hit-before.png), [after](d5-end-done-hit-after.png), [full-results repeat before](d5-full-end-toast-repeat-before.png), [after](d5-full-end-toast-repeat-after.png), [repeat hit-test data](toast-hit.json). The repeat screenshots include the ending animation; the original settled screenshot confirms the same obstruction after animation. Esc successfully returned Home.

**Suspected cause:** `apps/desktop/src/retro.css:217` fixes the toast stack 20 px from the bottom with z-index 30; `apps/desktop/src/Toast.tsx:294–295` fans and holds it on hover. The full results footer occupies that space. Existing review/phone toast offsets do not protect this ending.

**Suggested fix:** reserve a notification position clear of the full ending's footer, including a fanned stack and its tooltips. Check actual pointer hits on Done after a failed rating, successful retry and Undo/Redo.

## UX misses

### Review Ask gives no guidance through a minute-long wait

**Mac · repeated in the main review and quick quiz: 3/3 long-wait observations.** The request worked, but animated dots alone left me guessing whether to wait, stop, or resume reviewing. This cost more time across the days than either confirmed bug.

- Day 1: opened Ask after revealing the sleep exercise and asked for a concrete example. It still showed only dots at **61,692 ms**; I closed the chat and continued. [Wait screenshot](d1-ask-wait.png).
- Day 5: asked for a concrete pricing example. It was still pending at **68,825 ms**, then produced its first response at **84,298 ms**. The captured later [screenshot](d5-ask-wait.png) shows the completed reply, not the wait.
- Day 5 follow-up: asked what evidence would justify raising the price. [A scheduled 50-second screenshot](d5-ask-followup-50s.png) again shows only dots; the request was still pending at **99,604 ms**, when I chose Stop.

**Expected/change:** use the same elapsed-wait guidance as the Explain checker: explain a long wait and that I can continue reviewing while the reply completes, or stop. `apps/desktop/src/Ask.tsx:239–252` draws only dots until text arrives. This is adjacent to **F1136**; the completed Explain path did show its fixed long-wait wording. I am not claiming the full tutor's fixed path regressed. The replies were real Codex calls, without injected delays. The pricing reply clearly labelled its invented dollar amount; no plainly wrong AI answer is reported.

### Touch Later undo is undiscoverable in this browser

Two phone Laters had no visible Undo action. Reading `apps/desktop/src/phone/native-undo.ts` explained the intended shake/three-finger gestures. This is the existing **F161 design**, not a new bug: the supplied browser cannot exercise UIKit's undo manager. An unobtrusive first-use cue could explain it; no standing tooltip is needed. Rating Undo/Redo was reachable through visible controls and passed.

## Known rows seen come back

No confirmed exact recurrence of a numbered fixed row. These nearby fixes held in the tested paths:

- **F996:** the two simulated minutes reading a source during an Explain check did not enter review credit. The saved rating had 104,092 ms, consistent with the roughly 104 seconds of review, not review plus the 120,000 ms reading interval.
- **F997:** the original quick goal-crossing rating showed its ending without offering the next question. The new failure is specifically Redo.
- **F1020:** Undo restored the completed Explain answer, both missed marks and feedback. [Screenshot](d4-completed-grade-undo.png).
- **F1012:** Esc during a delayed rating was remembered and ended after the save.
- **F1131:** phone Rating → Undo → Redo → No idea reached No idea, without the old toast interception.
- **F1136:** Explain's long wait correctly offered self-rating; Review Ask's separate renderer is the gap described above.
- The explicitly excluded open rows and F1183 were not promoted as new findings.

## Saved ratings, dates, counts and skill checks

- **Every new rating write:** 74 Mac and 17 phone writes, including undone writes, matched independent `ts-fsrs` calculations for due, stability, difficulty, elapsed/scheduled days, repetitions, lapses, state and learning steps: **zero mismatches**. Full effective-history replay also matched final due dates for all 60 Mac and 14 phone exercises touched. [Mac audit](audit.json), [phone audit](phone-audit.json), [audit script](audit.cjs).
- **65 Mac + 16 phone effective ratings** remain. The five extra Day 5 Mac ratings were follow-up obstruction tests, included in all totals. Phone's corrected `Consolidation` answer saved `retried: true` and the learner-chosen Hard.
- **35 Mac Today responses** matched saved capped review time. **38 returned queue entries** for exercises rated in this run matched their saved next-due time. The Mac's missed Day 3 added no rating or reset; subsequent dates started with zero minutes today. These are sampled queue checks, not proof of every ordering rule.
- **490 skill checks:** all 14 Mac skills' solid-memory counts and depth agreed with the saved journal across 35 Today responses. The phone Learning page showed 24 solid memories and reopened successfully; no claim of opening all 14 phone skill pages. [Verification](verification.json), [phone Learning](d3-learning-reopened.png).
- **12 Mac end responses and 2 phone end records** matched effective session rating count, memories kept and capped memory-depth gain at the time of ending. One phone record is an empty startup session. [Phone receipts](phone-receipt.json).
- Final main rings showed **18, 16, 17, 21 and 20 minutes** during the five primary days, with bonus dots where appropriate. Day 5 rose to **22 minutes** after the follow-up checks. The ring is day-wide; memories kept is session-specific. [Day 3](d3-end-settled.png), [Day 4](d4-end-settled.png), [primary Day 5](d5-end-settled.png), [final Home](d5-home-final.png).
- New-exercise counts were **0, 3, 3, 4, 1** for the active device on each day. No daily new-exercise limit was reached. This run cannot certify the limit boundary.
- One real Explain grade completed in **98,870 ms**, correctly rejecting a rehearsal-scheduling answer to a readiness-check question. Saved provenance was `codex gpt-6.2-sol grade@4`; my chosen Again was recorded. Its answer and feedback survived Undo. No AI rating was automatically recorded.

## Where the minutes went

Review is **saved goal credit**, including simulated thinking and real waits while Review was visible, capped at three minutes per rating. Waiting is the sum of measured action times; it overlaps review credit, includes lower bounds where labelled, and must not be added to it. Tool orchestration and untimed investigation are not invented as learner minutes. Reading was one explicitly simulated two-minute source visit. Adding was zero throughout.

| Day | Device / method | Review credit / ratings | Reading | Adding | Measured waiting | Lost or extra work |
|---|---|---:|---:|---:|---:|---|
| Dec 1 | Mac | 17:59.090 / 15 | 0 | 0 | ≥66.892 s | Ask still dots at 61.692 s; resumed review. |
| Dec 2 | Mac, keyboard only | 15:49.662 / 15 | 0 | 0 | 7.277 s | Goal announcement lost after Redo; next ordinary rating restored it. |
| Dec 3 | iPhone, touch only | 17:01.634 / 16 | 0 | 0 | 3.199 s | Had to read code to understand Later undo; native gesture path unavailable. |
| Dec 4 | Mac | 20:53.537 / 15 | 2:00 simulated | 0 | 108.161 s | Quick ending lost after Redo; 98.870 s Explain check. |
| Dec 5 | Mac | 22:01.855 / 20 | 0 | 0 | ≥197.142 s | Quick ending lost again; two obstructed Done presses; five extra ratings to bound the obstruction. |

## Felt slow

[Every measured wait, slowest first](felt-slow.md) lists all 131 measurements. The longest were the stopped follow-up (still pending at 99.604 s), Explain grading (98.870 s), Ask's first response (84.298 s), and the earlier Ask observation (61.692 s). Phone startup took 1.217 s. The deliberately delayed rating plus Esc took 2.631 s; its disabled controls appeared after **5 ms**, so it was not a silent press. Ordinary rating completions were generally fractions of a second. A completed-action duration above 100 ms is not evidence of missing immediate feedback; most presses were not instrumented at that granularity. The seven-second blocked Done locator timeout is reported as obstruction evidence, not app latency.

## What passed

- Fifteen or more effective ratings on each active day; sessions continued beyond the main daily goal.
- Main review Later → Undo → Redo preserved the answer draft; ratings and edits followed history correctly outside the goal consequence.
- The entire Day 2 flow used keys: review picker/start, typing, Later, rating, edit/save, history, Ask/send/close, ending and Home. No unreachable key action was encountered in that route.
- Day 3 used taps, including visible rating Undo/Redo, exercise editing, a Fact second try, ending and skill navigation.
- Missed exercises returned in-session; corrected second tries kept the learner's rating.
- Exercise edits reached canonical Mac files or the phone's IndexedDB overlay.
- Failed ratings retained the answer; retry after clearing the failure saved once.
- Esc during a slow rating respected the save; reading from Review paused its clock.
- Goal and bonus-ring totals matched saved review time; successful receipts matched their sessions.
- Real Explain feedback and its AI provenance were saved; Undo restored the completed check.

## Boundaries and cleanup

All scripts, reports and screenshots are under `codex-out/reviewer2/`. No repository source/decision/finding edits or commits, personal-library access, app installation, server/watchers, browser launches, other testers' ports or folders. At most one owned context and two pages were open at a time; all owned pages/contexts and the bounded interactive driver were closed. Scripts ran as CommonJS through Node. The first non-interactive driver opened Home, then closed cleanly; no test write occurred there. The checkout was first observed at `6d8eb53ee83fe0536317f94e1379444b95e4c993` and ended at `3f854f96304a53a29ae4ed65760fc709d3d83581`, advancing externally during the run; source references are suspected causes from the inspected files. The supplied bundle's exact build commit was not independently certified. The saved command evidence is gzip-compressed to keep non-image artifacts below 200 KB (about 123 KB at final validation). Browser mock/native limitations and unsuccessful selectors are excluded from product findings.
