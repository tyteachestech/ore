# Commuter friction log

Five retained days: November 30–December 4, 2026, 08:00 Pacific starts. Three bursts each day: review, book/notes, Feed/Home. One persistent page for this retained journey. The initial discarded setup attempt is separated below. Notes below combine observations recorded during the run with the saved timing ledger; durations not measured are explicitly unmeasured.

## Before the retained journey

- Setup / Step 6, adding: the supplied big seed had no feeds and no long book (largest source 4,350 bytes). Added public-domain Franklin text through the phone’s file chooser and followed a real feed through the UI. This is a fixture gap, not an app finding.
- Setup / Step 6, Feed: following Simon Willison initially failed with a clear connection message. Browser console showed CORS refusal. A native-fetch override did not fix it; the retained run uses Playwright route.fetch with the real response and an added Access-Control-Allow-Origin header. No feed results or dates were fabricated.
- Setup / Step 6, adding: filling the add textarea with the whole 467 KB book made the page unresponsive to automation, then eventually responsive again. No valid action-to-recovery duration was captured. Stopped that client; discarded its single rating and repeated the journey from the seed. File import then succeeded. Not reproduced twice; not promoted to a finding. No other tester’s process was touched.

## Day 1 — November 30

- Step 3, Review: left a typed Fact answer, returned through the two review-start controls, and recovered its exact text. One rating saved. The two controls cost extra taps, but the skill chooser is deliberate; not filed as a bug.
- Step 6, Read: imported Franklin, used Find to reach “From a child I was fond of reading,” double-tapped the paragraph to highlight it, and wrote a source note. File import avoided the setup paste stall. Ordinary first-paint acknowledgement was not instrumented.
- Step 6, Feed: a November 29 post said **Today** on November 30. Two rows had the mismatch. Had to check the feed’s publication timestamp to establish which day it meant. The row should use calendar days. See day1-feed-later.png and simon.xml. This is finding C1.
- Step 6, Feed: swiped the illustrations post left and found it in Later. The next action’s orientation depended on the view label, which correctly changed to Later.
- Step 2, Home: returning to Today took **948 ms** to complete the automated tap; includes the preceding drawer transition. No blank interval was isolated.

## Day 2 — December 1

- Step 3, Review: same-day interruption restored the answer; another rating saved. New-day Home began at zero; yesterday’s short day remained short.
- Step 6, Read: book reopened around the previous passage and restored the source note. Revised it and left. Looking for passage help exposed no tutor action on the phone. Later code inspection confirmed the deliberate Mac-only tutor (D227/D382); the screen did not explain that absent route. No phone AI feature is claimed tested.
- Step 6, Feed: opening the Later article took **1,301 ms** to its readable document. It showed Not saved. Leaving without annotation removed the temporary source; Later kept the post.
- Step 6, Feed: after reload and returning to Recent, the same November 29 rows said **Yesterday** on December 1. Second date-label reproduction, now two calendar days old. See day2-feed-dates.png.

## Day 3 — December 2

- Step 3, Review: third same-day interruption restored its typed answer; one rating saved.
- Step 6, Read: first tap on the long book’s existing highlight soon after opening exposed no Note field; a later second tap did. **Two presses**, exact delay not isolated. This matches open F956/F856’s early-touch limit; only one instance here, not a new or twice-verified finding.
- Step 6, Read: added a highlight note. At a reduced 390×510 viewport the field remained visible. This is a layout probe, not a native-keyboard pass.
- Step 6, Feed: long-pressed a post, muted “datasette,” and saw matching rows disappear. Pulled down; no search sheet interrupted the Feed. The pull was synthetic touch events, not a certified native gesture.

## Day 4 — December 3

- Step 3, Review: three Fact answers and ratings. The end reported three memories kept and +24 days; files agree.
- Step 6, Read: restored the highlight note, edited it, and saved a question in Collected. With no phone tutor route, wrote my own answer instead. This changed the task from asking for help to recording a question/answer; no AI response was produced.
- Step 6, Feed: reopened the Later article and wrote a source note. The article became a saved source. It subsequently left Later and was available on Home; no lost source.

## Day 5 — December 4

- Step 3, Review: three Fact ratings. The end reported three memories kept and +41 days; files agree. The repeated cognitive-load prompt at the next exercise is a different seeded exercise, not a repeat of yesterday’s rescheduled ID.
- Step 6, Read: edited the long-book source note. An initial injected-failure observation did not capture its error; excluded from feedback claims. Its draft survived reopening and the eventual file matched.
- Step 6, Read: a second, controlled note-save failure on the saved Feed article showed **Notes not saved: Commuter storage blocked** by the 1,500 ms observation. Old file remained intact and new text remained in the editor. Clearing the failure and leaving saved the new text. This is an injected recovery cost, not a product bug. Exact first-feedback latency was not measured.
- Step 6, Feed: Later was empty after the article became a source; reopened it through Home and verified its note. Right swipe marked another post read; Undo wrote the inverse. Native haptics not verified.
- Step 2, Home: reload retained all five short days, nine ratings, notes, highlight edits and mute words. No day was marked complete.

## Action waits above 100 ms

These are performance.now() measurements around Playwright actions. They include actionability waits and screen transitions. They do **not** establish an unanswered press for that whole interval. No continuous first-feedback recorder was used, so the requested 100 ms acknowledgement threshold is not exhaustively certified. Selector mistakes, fixed observation waits, report writing and the discarded setup are excluded.

| Day | Action | ms |
|---|---|---:|
| 1 | Import Franklin text file | 213 |
| 1 | Start selected review | 483 |
| 1 | Leave mid-exercise | 435 |
| 1 | Resume exercise | 460 |
| 1 | Confidence | 368 |
| 1 | Leave review | 116 |
| 1 | Open Franklin | 221 |
| 1 | Today | 392 |
| 1 | Drawer Feed | 378 |
| 1 | Feed | 366 |
| 1 | Follow | 362 |
| 1 | Follow real feed | 370 |
| 1 | Today | 948 |
| 2 | Start selected review | 489 |
| 2 | Leave mid-exercise | 406 |
| 2 | Resume exercise | 473 |
| 2 | Confidence | 369 |
| 2 | Read book again | 162 |
| 2 | Source actions | 387 |
| 2 | Feed | 378 |
| 2 | Open Later article | 1301 |
| 2 | Recent | 366 |
| 2 | Today | 442 |
| 3 | Start selected review | 476 |
| 3 | Leave mid-exercise | 423 |
| 3 | Resume exercise | 489 |
| 3 | Confidence | 371 |
| 3 | Read Franklin day3 | 166 |
| 3 | Feed | 379 |
| 3 | Mute datasette | 387 |
| 3 | Today | 439 |
| 4 | Start skills | 466 |
| 4 | Book day4 | 151 |
| 4 | Feed | 381 |
| 4 | Feed views | 378 |
| 4 | Later | 364 |
| 4 | Open saved Later post | 306 |
| 4 | Today | 443 |
| 5 | Start day5 | 461 |
| 5 | Book day5 | 173 |
| 5 | Feed | 379 |
| 5 | Today | 455 |
| 5 | Kept article from Home | 450 |
| 5 | Final book reopen | 164 |
| 5 | Feed last burst | 371 |
| 5 | Views | 386 |
| 5 | Recent | 371 |
| 5 | Today | 456 |
