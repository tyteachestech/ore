# Newcomer — first five days with Ore

Used the supplied Mac release app in WebKit at 1280×800, with 2× screenshots, on November 30–December 4, 2026. Started with no sources or exercises (the supplied `init` library already had nine skills). Covered empty Home, All sources, command palette, an empty skill and Collected; imported a live web article, `paper.pdf` and `chapters.epub`; highlighted, made a Key point, finished the article, received four real AI exercises, and completed nine effective reviews across four active days. Day 3 went from nothing due at 08:00 to three due at 08:10; Day 4 was missed. Also covered first settings, skill creation and filing, source/skill notes, undo, an interruption, failed note/rating writes, and quick quiz with nothing due. Two repeatable findings follow from [the friction log](log.md). Skipped iPhone, native shell behavior, video playback, long sessions/bonus laps, and pure visual taste. Prior-round findings and the registry were checked; no repository files were changed.

## Findings, ordered by learner cost

### 1. Undoing an Explain rating clears the answer and feedback

**S2 · Mac · Reproduced 2/2, on Days 1 and 2; Day 2 began with a fresh reload.**

I wanted to change a rating. Undo returned to an empty answer field instead of the already-checked answer. Changing the rating therefore required typing again and repeating the AI check, or revealing the answer through No idea and losing the typed answer from the replacement rating.

1. From a fresh page, open a library with an Explain exercise. In this run, add and finish `https://www.nngroup.com/articles/recognition-and-recall/`, wait for its drafts, then use **Source actions → Review this source**. The following day, Home's **Start review** also reaches its remaining drafts.
2. Type an answer, choose confidence, press **Check**, and wait for the grading to finish.
3. Press **Good**. Once the next exercise appears, press **⌘Z** to correct that rating.
4. Wait for the original exercise to return. Inspect its answer field and try to choose **Hard**.

**Expected:** the original checked answer, confidence, feedback and rating controls return, so only the rating needs changing. **Actual:** the original question returns with a blank field and no rating controls; the grading is gone from this screen. On Day 2 I retyped **116 characters** and waited another **7,909 ms** for the same answer to be checked, after the first check had taken **10,417 ms**. The replacement Hard rating then saved correctly. On Day 1 the reveal-and-rate workaround required an additional Good confirmation because No idea marked every point missed.

This is not deletion of the append-only review history: the original answer remains in the undone log record. The scheduling undo works. The friction is the unnecessary loss of the answer/feedback state while correcting a rating.

Evidence: [Day 1 original checked answer](d1-first-review-answer.png), [Day 1 returned blank question](d1-rating-undo-settled.png), [Day 2 before Undo](d2-answer-before-undo.png), [Day 2 after Undo](d2-answer-after-undo.png), [command trace](commands-bridge.jsonl), and [saved reviews and accounting](reconciliation.json). The driver also checked the Day 2 field's actual value: empty.

Suspected cause, inspected after reproducing: `apps/desktop/src/review-session.ts:698` undoes the rating and `:739` restores the queue, without restoring the checked UI state. `apps/desktop/src/Review.tsx:270` clears the answer, confidence and grade during reset; `:318` runs that reset when the exercise changes. Later has a separate state-restoration path at `:294`, but rating Undo does not use it. No matching existing finding was found.

### 2. The first PDF's table becomes paragraphs, with no table learning controls

**S2 · Mac · Reproduced in 2/2 settled reading sessions, Days 3 and 5. One import, reopened after a fresh page; not two independent model runs.**

The PDF's small comparison table looks like unrelated prose in Ore, and cannot be used as a table for covering a column or making a cell exercise. Its numbers remain present, and Original provides a readable fallback.

1. From a fresh page, open **Add → File**, select `packages/core/test/fixtures/intake/files/paper.pdf`, and press **Add/Enter**.
2. Open **Retrieval practice**. Let the background “Reading the pages for headings, tables and formulas…” operation finish.
3. Open the **Original** tab. Compare its **Method / Effect size** table with the Reader's Spacing section.
4. Reload/reopen the source and compare again.

**Expected:** the two-column, three-row table remains a table in `doc.md` and in the Reader, with its headers and cells available for learning. **Actual:** the Reader contains the paragraphs `Method Effect size`, `Retrieval practice 0.61`, and `Rereading 0.13`. It has **zero `.doc table` elements**. The completed background log says **“Found nothing to change in Retrieval practice.”** There is no continuing wait or warning that the table was missed.

Evidence: [original beside the imported text](d3-pdf-original.png), [fresh-page repeat with the table region visible](d5-pdf-table-repeat-settled.png), and [saved files](d5-files.json), including the PDF background log and `doc.md`. The original fixture stays unchanged in the repository.

Suspected cause: the source's `layout.json` classifies the entire table as one `kind: "text"` block, with `PaddleOCR-VL-1.6 (paddleocr 3.7.0)` provenance. `packages/core/src/ingest/paddle.ts:96` recognizes only blocks labelled `table`; `:103` accepts other textual blocks as prose. `packages/core/src/ingest/pdf.ts:655` and `:673` build tables only from those table regions. This points to a missed layout classification, not lost PDF bytes. F151–F153 concern formatting inside recognized tables; this table is never recognized. Original, header association and figures were not otherwise comprehensively audited.

## Known rows seen come back

No confirmed recurrence of an existing fixed row. The early suspicion that empty-library Start review silently did nothing was withdrawn: a later snapshot caught the useful **“No exercises yet. Mark Key points in a source and Finish it…”** message (F270 held). F739's date forwarding held. The effective Codex model menu was consistent (F1002). A failed note save offered **Try again** and recovered (F999); its saved words survived to Day 5. Leaving immediately after a rating reached the ending (F1012). The named open exclusions were not refiled.

## Saved days, due dates and end screens

[Reconciliation script](reconcile.py) · [results](reconciliation.json) · [command responses](commands-bridge.jsonl). The audit reads the saved Markdown/YAML/JSONL; it never writes the library.

- **11 successful rating writes**, **2 subsequently undone**, **9 effective ratings**. Every requested human rating matched its saved response, including ratings different from the AI suggestion.
- **39 Today responses** matched the effective saved elapsed-time sum and the first-seen count. Review credit is capped at three minutes per rating (`packages/core/src/study.ts:142–145`). The run did not advance the clock while an exercise was open.
- **7 returning queue entries** matched their latest saved next-due timestamps. Day 3 at 08:00 had none of the three returning exercises due; at 08:10 all three were due. Day 5 returned the exercise missed on Day 3 and another whose scheduled date fell on the missed day.
- **7 session-end responses**, including empty sessions, matched saved rating and kept-memory counts. The four nonempty endings showed **2 memories kept** each; Day 3 also showed **1 missed**. The displayed memory gains, **+5 / +4 / +17 / +13 days**, matched their receipts; those gains were not independently recomputed from FSRS.
- The Day 1 ring showed **1 of 10 minutes**, Day 2 **0 of 5**, and Days 3/5 **1 of 5**, consistent with whole-minute display of the saved times below. Day 2's sub-minute session was credited despite showing zero whole minutes. Days 1/2 counted as met because nothing remained due, as the existing daily-goal rule permits.
- The article retained its original HTML, images, transcript, highlight, recall, quiz answers and Done state. Four article exercises record Codex/model/prompt provenance. Two later drafts came from the PDF source note; they remained unreviewed at the end. No new-per-day limit saturation was attempted.
- The missed calendar day has **zero reviews and zero review milliseconds**. Weekly progress remained; the return did not show streak loss or a penalty.

## Where the minutes went

These are compressed simulated visits, not a complete human time budget. Review is saved app credit and includes time the automated learner spent inspecting the active exercise. Reading/composition was not separately timed. AI waits overlap review and must not be added to it. The waiting column includes only the reliably measured grading intervals; it undercounts Day 1's quiz preparation and recall feedback. No reading or import time appeared in the saved review total.

| Day | Review credit | Ratings | Reading | Adding | Measured AI waiting | Lost / repeated effort |
|---|---:|---:|---|---|---:|---|
| 1 · Nov 30 | 1:12.163 | 2 | Article, PDF and short EPUB; unmetered | Article ≤6.003 s; PDF 2.315 s; EPUB 0.293 s to Add closing | ≥30.809 s | Rating Undo required a new reveal/rating sequence; cost not separately timed |
| 2 · Dec 1 | 0:38.778 | 2 | PDF note; unmetered | None | 27.234 s | Re-entered 116 characters and repeated a 7.909 s grade; deliberate failed-note recovery |
| 3 · Dec 2 | 1:10.541 | 3 | Skill note, article filing, PDF comparison; unmetered | None | 17.306 s | Opened Original to recover table structure; deliberate failed-rating retry |
| 4 · Dec 3 | 0:00 | 0 | Missed day | None | 0 | None |
| 5 · Dec 4 | 1:11.111 | 2 | PDF/table and note revisit; unmetered | None | 20.289 s | PDF table still requires Original; interrupted answer itself survived |

## Felt slow

The slowest directly measured foreground wait was **11,397 ms** for Day 5's second Explain grade. Other completed grades generally took **7–10 seconds**. Those waits showed **Checking your answer**; ratings and the reference answer were available during checking. This is recorded friction, not a new defect in the waiting UI or a claim about Tyler's usual model.

[Every recorded action measurement, slowest first](felt-slow.md), including sub-second actions, partial/upper-bound measurements and overlapping CLI timings. No new blank wait exceeding one second was established. This run does not certify first-painted feedback within 100 ms for every control.

## What passed

- Empty Home and All sources explained how to add; empty review explained how to obtain exercises.
- Empty skill and Collected showed next actions without false retention percentages.
- The article, PDF and EPUB were added through the UI; the EPUB's two headings and author survived.
- First source Undo/Redo, Key point conversion Undo/Redo, first skill creation Undo/Redo, filing Undo/Redo and daily-goal Undo worked.
- An ordinary source-note typing Undo survived leaving and reopening.
- First real exercises appeared, were labelled New, and began normal scheduling after a human rating.
- The first two-exercise ending and subsequent small counts matched saved records; **1 highlight** and **1 missed** used singular labels.
- The goal changed to five minutes, the morning-coffee plan saved, the effective AI provider was clear, and sound effects could be switched off.
- Source and skill notes reopened; a failed source-note write could be retried without retyping.
- A failed rating preserved the answer and controls; successful retry recorded one rating.
- An answer interrupted with Esc resumed with the exact typed words on Day 5.
- Quick quiz with nothing due said **“All caught up. Nothing is due right now.”**

## Limits and cleanup

Stats was not a separate navigation item; the empty and populated skill pages were inspected instead. The first bare-highlight creation's Undo was not isolated from its later Key point conversion. A native file picker was represented by the supplied `__ORE_PICK` hook, and quick quiz used `__ORE_LABEL`/`quiz-open`; neither proves the macOS menu-bar/window path. The first quick-quiz attempt fired before its listener was ready and produced a blank harness page; the second, correctly initialized attempt is the reported pass. The embedded video player could not start in the supplied shell mock, which provides no player port; no video defect is claimed.

Some early screenshots caught loading placeholders or an ending mid-animation; findings rely on settled repeats. Selector timeouts, a terminal-input truncation, and script-inspection delays are excluded from product waits. The raw bridge capture included image responses; `commands-bridge.jsonl` retains only the 381 command responses and parses without errors. The audit is targeted, not an independent FSRS implementation or exhaustive intake evaluation.

After replacing a transition screenshot with a bounded fresh-page PDF check at 09:00 on Day 5, all owned pages and contexts were closed; the driver printed **“CLOSED owned pages and context”** and exited. No supplied server was started/stopped. No library file was directly edited. All artifacts are under `codex-out/newcomer/`; `~/Ore`, `/Applications/Ore.app`, other testers' folders and ports were untouched. Tracked Git status remained clean at `a5719e03fe819cadbfb4074454b0d32616c88285`. No fixes, repository tests, commits or pushes were made, as this was findings only.
