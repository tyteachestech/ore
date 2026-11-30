# Finisher — four days finishing sources

Used the supplied Mac release app in shared WebKit at 1280×800, 2× screenshots, on November 30–December 3, 2026. Took **five sources from their first opening to Done**, answered prequestions, read and recalled them, received real Codex feedback, waited for **19 new exercises**, edited one, dropped one, and reviewed an exercise from each source on both following days. Covered a 616-word chapter recall, finishing without highlights, leaving and reopening Finish, double-clicking Done, running Finish again on a Done source, Finish Undo/Redo, feedback failure twice and delayed recovery, and finishing after the review goal. **One repeated S2 finding; no demonstrated loss of saved recall, crash, or blocked daily loop.** Read the supplied agreements, prior two rounds and relevant findings first. Skipped iPhone/native Tauri, media playback, missed days, new-limit saturation, large books and unrelated known issues. No Try or Dig was offered by the observed endings, so neither loop is claimed as tested. These were compressed visits with some advanced thinking time, not four natural-length human sessions. [Friction log](log.md) · [file reconciliation](reconciliation.json) · [complete saved data](verification.json).

## Findings, ordered by learner cost

### F-new-finisher-prequestion-click-away — The last prequestion guess does not save when the learner starts reading

**S2 · Mac · 2/2 sources; later expiry also confirmed on both.**

The normal sequence “answer the last question, click into the article, read, Finish” leaves that guess outside the source’s saved prequestions. Finish cannot compare it with the later answer. After the local draft expires, the earlier words disappear. The first question appears to save automatically when the learner clicks the next question, making the last question’s different behavior particularly easy to miss.

1. From a fresh Mac page against the untouched seed, open **Building Effective Agents** and expand **What do you already know?** A newly imported copy of the included [Practice Fieldbook](practice-fieldbook.epub) provides the second reproduction after its prequestions arrive.
2. Type a guess for the first question. Click the next question; the first guess gets a check and is saved. In the book, the first two guesses were saved with Enter.
3. Type the last guess. Click the article and read to the end, without pressing Enter in that field or selecting another prequestion. For Agents the text was “A workflow has fixed steps; an agent chooses what to do next.” For the book it was “Practise the missing idea again after a delay.”
4. Press **Finish**, save the free recall and answer the quiz. Earlier saved guesses appear under **Before reading you wrote**. The last question has no such comparison, although its typed guess was still visible in the reader behind Finish.
5. Finish the source. Reopen it from a fresh/reloaded page two days later and expand the prequestions: that last field is blank; the earlier saved guesses remain.

**Expected:** clicking away commits the guess, consistent with the desktop’s edit-in-place rule; at minimum, the field must make its required commit step clear and Finish must not silently omit the attempted answer. **Actual:** only Enter, `?`, or moving to another prequestion calls the save path. Clicking the article or Finish keeps only a temporary local draft. There is no Save control or Enter-to-save hint beside the field. The canonical `doc.md` has no `before` for that question. The draft expires after 24 hours. This is loss of an uncommitted attempt, **not deletion of a previously saved record**, hence S2 rather than S1.

**Reproduction:** missing comparison on Agents question 2 and Fieldbook question 3 on Day 1; empty fields on Fieldbook Day 3 and Agents Day 4. The explicit-Enter path worked on the other sources.

**Screenshots:** [typed but uncommitted Agents guess behind the finished quiz](d1-agents-feedback.png), [book guess before Finish](d1-book-unsaved-guess.png), [book quiz omitting the guess](d1-book-missing-before.png), [book blank two days later](d3-book-guess-after-two-days.png), [Agents blank on Day 4](d4-agents-expired-guess.png). Canonical evidence is in the daily file snapshots and `verification.json`: Agents `prequestions[1].before` and Fieldbook `prequestions[2].before` are absent.

**Suspected code, inspected:** `apps/desktop/src/Reader.tsx:4694` documents the one-day draft; `:4760` implements `keep`; `:4822` renders the field with `onChange` and Enter handling at `:4838`, but no blur save. `apps/desktop/src/util.ts:54` sets the 24-hour default; `:88` applies it. Line numbers reflect the checkout inspected at report time. I needed that code to understand why one guess saved and the next did not. The screen should make this distinction unnecessary or explicit.

## Repeated cost that is not a new defect

Real AI waits cost more measured time than any navigation problem. The first Finish check took **35.774 s** for Clear explanations and **45.091 s** for Teaching Workshop because key points were still being prepared. Recall feedback took **15.900–26.882 s** in the directly timed successful flows. Exercise drafting took **37.725–67.154 s** in the four directly timed runs; Agents took **53.775 s to first file creation**, measured from saved timestamps rather than a UI stopwatch. These waits were visible, and the learner could leave the closing card while drafting continued. The report does not label slow Codex output itself a new UI bug. The slow first checks, feedback and drafting are kept separately in the log so their overlap is not mistaken for additive lost time.

## Known rows seen come back

No fixed row was confirmed to have returned. **F734 held:** Review this source said “This source’s exercises are still being drafted.” during the Workshop run ([evidence](d2-workshop-drafting.png)). **F739 held:** the page’s forward dates reached the saved CLI ratings and daily totals. No stale-prequestion recall-feedback error of **F742** appeared. The injected recall-feedback error was deliberate and is not a regression claim. The named open exclusions and prior-round findings were not refiled.

## Saved-source and daily checks

| Source | Finished | New exercises | Following review dates |
|---|---|---:|---|
| Building Effective Agents | 2026-11-30 | 6 | 2026-12-01, 2026-12-02 |
| Practice Fieldbook | 2026-11-30 | 4 | 2026-12-01, 2026-12-02 |
| Lecture 4 the testing effect | 2026-11-30 | 2 | 2026-12-01, 2026-12-02 |
| Clear explanations through examples | 2026-12-01 | 3 | 2026-12-02, 2026-12-03 |
| Teaching Workshop | 2026-12-01 | 4 | 2026-12-02, 2026-12-03 |

Every target is still Done after the final reload, has a `finished_at` on the intended simulated day, has its recall in both metadata and its source note, and has saved AI recall feedback. All 19 new target exercises record vendor, model and prompt version. Teaching Workshop additionally retains chapter 1’s recall and feedback under **Teaching a decision**. The three imported sources finished with no highlights. Final Home’s Continue reading contains only the unfinished habit seed and Testing Effect source; none of the five finished targets reappears ([reloaded Home](d4-reloaded-home.png)).

The original seed had eight exercise files. The final library has 34: eight originals, 19 from these five completions and seven from the app’s background catch-up of other seed sources. One target exercise is retired. Do not attribute all background additions to the finishing journey.

| Day | Ratings | Credited review | Newly introduced by this run | Home new today |
|---|---:|---:|---:|---:|
| 1 · 2026-11-30 | 1 | 0:33.211 | 0 | 1 |
| 2 · 2026-12-01 | 6 | 13:03.135 | 5 | 5 |
| 3 · 2026-12-02 | 5 | 2:03.098 | 2 | 2 |
| 4 · 2026-12-03 | 2 | 1:16.800 | 0 | 0 |

The Day 1 Home new count includes one preexisting seed finishing review, later on that calendar date; this tester introduced none that day. Four Day 2 ratings deliberately advanced thinking time by three minutes each. Their raw elapsed times exceed three minutes, but each credited exactly the documented cap, yielding **12 minutes** at that session’s end. Its ring exposed **12 of 10 minutes today**, with **2 memories kept, +24 days, 2 missed** ([settled ending](d2-end-settled.png)). Further short reviews brought Day 2 to **13:03.135**. Reading and finishing afterward did not increase that total. Day 3 and Day 4 were moved first to 08:00 before reload, then later within the same morning to pass the saved due times; no clock went backward and timers were never installed/frozen.

[Reconciliation](reconciliation.json) checks all **14 ratings** against the submitted choices, all **13 end receipts** (11 nonempty) against recorded review count, first-pass kept memories and rounded capped stability gain, and each day’s credited time/new count against the last Today response. **Seven returning queue entries** match their saved next-due timestamps. The dropped exercise, `01M8PK9388C79QG43VXR7865BC`, is retired and absent from **10 subsequent captured queues**. The edited exercise, `01M8PK9388C79QG43VXR7865BB`, returned on Day 3 without New and with the revised answer ([evidence](d3-agents-edited-grade.png)). This is a targeted queue/date audit, not an independent reimplementation of FSRS or a check of every remaining seed exercise’s rank.

## What passed

- Five completed sources each produced real exercises and supplied a returning exercise on both following days.
- Prequestions explicitly committed with Enter persisted and appeared in Finish’s before/after comparison.
- Leaving the Agents free-recall step with Esc and reopening Finish restored the exact typed recall.
- Free recall, quiz answers, confidence, checks and AI provenance persisted through completion and later reloads.
- A chapter recall saved under its own heading, received real feedback and remained beside the whole-source recall.
- Sources without highlights still drafted exercises from their questions and recall.
- Running Finish again on the already-Done Agents source restored its saved recall/answers and refreshed feedback while preserving its original finished date, the exercise-file set and source-note bytes ([repeat audit](repeat-verification.json), [second Finish](d4-repeat-finish-feedback.png)).
- Double-clicking the book’s Done created one finish; Undo removed its finished state and restored Continue reading; Redo restored Done with one four-exercise draft set.
- Two injected recall-feedback failures retained the saved recall and exposed Try again; clearing the failure with a 3-second delayed response recovered real feedback ([failed](d1-feedback-failed.png), [repeat](d1-feedback-failed-repeat.png), [recovered](d1-book-feedback-recovered.png)).
- Finishing two sources after meeting the daily goal preserved that goal and kept reading time out of review credit.
- Editing and dropping new exercises worked; rating introduced exercises into the schedule, and the human rating remained independent of the AI suggestion.
- Next-day daily totals reset, and the checked review timestamps, due dates, end receipts and daily counts matched the canonical files.

## Where the minutes went

This is **not a complete wall-clock time budget**. Reading/composition and tooling time were not separately metered. Review is saved, capped app credit; Day 2 includes synthetic thinking time. The waiting column sums only successful foreground action intervals over one second; background drafting overlaps other work and is listed separately. Do not add these columns together.

| Day | Review credited | Reading | Adding | Measured foreground waits | Lost / repeated effort |
|---|---:|---|---:|---:|---|
| 1 · Nov 30 | 0:33.211 | Agents, short fieldbook, lecture; unmetered | Three imports: 2.405 s total | 104.428 s; drafting separately 37.725 / 40.705 s, Agents file-creation interval 53.775 s | Two last guesses omitted; one 90 s seed prequestion wait; deliberate feedback retry |
| 2 · Dec 1 | 13:03.135 | Clear explanations, 616-word workshop chapter and ending; unmetered | 0 | 213.753 s; background drafts 40.298 / 67.154 s | No additional unplanned lost text observed |
| 3 · Dec 2 | 2:03.098 | Reopened finished sources; unmetered | 0 | 49.827 s | Book’s last guess now blank; code inspection explained the expiry |
| 4 · Dec 3 | 1:16.800 | Reopened Agents and checked finished-source state; unmetered | 0 | 48.019 s | Agents’ last guess also blank; no new cause |

## Felt slow

Every recorded successful action interval and the separately labelled extra waits appear below, slowest first. These are action-to-ready-condition measurements, **not first-painted-feedback measurements**. A 1.1 s review startup displayed Getting your exercises; AI displayed Checking or Reading. No new unexplained blank wait over one second was confirmed. The run does not certify every control’s first feedback within 100 ms. [Standalone timing table](felt-slow.md) · [raw action measurements](timings.jsonl) · [CLI request durations](command-times.jsonl).

| Day | Action / endpoint | Measured ms |
|---|---|---:|
| 1 | Habit seed: prequestions never appeared (setup limitation; lower bound) | 90,000 |
| 2 | Teaching Workshop: background exercise drafting (CLI) | 67,154 |
| 1 | Agents: draft request to first exercise file (timestamp interval, not UI completion) | 53,775 |
| 2 | Workshop quiz 1 | 45,091 |
| 1 | Lecture 4 the testing effect: background exercise drafting (CLI) | 40,705 |
| 2 | Clear explanations through examples: background exercise drafting (CLI) | 40,298 |
| 1 | Practice Fieldbook: background exercise drafting (CLI) | 37,725 |
| 2 | Clear quiz 1 | 35,774 |
| 2 | Workshop whole recall feedback | 26,882 |
| 4 | Repeat Finish recall feedback | 21,352 |
| 1 | Book feedback retry with 3s delay | 20,952 |
| 1 | Agents: first quiz check (upper bound including inspection) | 19,988 |
| 2 | Save chapter recall and grade | 19,547 |
| 2 | Clear recall feedback | 18,863 |
| 1 | Lecture quiz1 grade | 18,269 |
| 1 | Lecture: write prequestions (CLI) | 17,674 |
| 1 | Agents recall feedback | 16,785 |
| 1 | Lecture recall feedback | 15,900 |
| 3 | d3-workshop Check | 12,773 |
| 3 | d3-lecture Check | 11,796 |
| 4 | d4-clear Check | 11,515 |
| 4 | d4-workshop Check | 11,117 |
| 2 | Clear quiz 3 | 10,323 |
| 2 | Workshop quiz 3 | 10,177 |
| 3 | d3-book Check | 9,906 |
| 3 | d3-clear Check | 9,738 |
| 2 | Day2 book Explain grade | 9,697 |
| 2 | Day2 Explain grade | 9,624 |
| 2 | Workshop quiz 2 | 8,961 |
| 1 | Lecture quiz2 grade | 7,920 |
| 1 | Agents quiz2 full grade | 7,843 |
| 2 | Workshop quiz 4 | 7,267 |
| 2 | Clear quiz 2 | 6,756 |
| 1 | Book quiz3 grade | 6,596 |
| 1 | Book quiz2 grade | 5,648 |
| 4 | Repeat finished Agents Done | 1,861 |
| 2 | Workshop after goal Done | 1,843 |
| 1 | Agents Done to Home | 1,834 |
| 2 | Clear after goal Done | 1,811 |
| 1 | Lecture Done | 1,351 |
| 1 | Book double Done | 1,330 |
| 3 | Review Clear explanations through examples | 1,142 |
| 3 | Review Teaching Workshop | 1,141 |
| 2 | Day2 review finished Agents | 1,137 |
| 4 | Review Clear explanations through examples | 1,136 |
| 3 | Review Building Effective Agents | 1,123 |
| 3 | Review Lecture 4 the testing effect | 1,107 |
| 3 | Review Practice Fieldbook | 1,101 |
| 4 | Review Teaching Workshop | 1,038 |
| 2 | Accept edited exercise with Again | 863 |
| 2 | Drop new exercise | 853 |
| 2 | Save recall | 817 |
| 1 | Import Practice Fieldbook | 814 |
| 1 | Add Clear explanations | 798 |
| 1 | Import Teaching Workshop | 793 |
| 4 | Day4 reload | 391 |
| 3 | Day3 reload | 384 |
| 4 | Open Building Effective Agents | 376 |
| 2 | Day2 reload to Home | 371 |
| 3 | Open Clear explanations through examples | 361 |
| 3 | Open Lecture 4 the testing effect | 357 |
| 2 | Edit new exercise Save | 352 |
| 2 | Save recall | 351 |
| 3 | d3-clear Hard | 351 |
| 3 | d3-workshop Hard | 345 |
| 3 | d3-agents-edited Good | 339 |
| 3 | d3-lecture Good | 337 |
| 1 | Save recall | 327 |
| 3 | d3-book Good | 326 |
| 4 | d4-workshop Good | 323 |
| 4 | d4-clear Good | 320 |
| 2 | Open Teaching Workshop | 315 |
| 4 | Open Building Effective Agents | 294 |
| 4 | Open Clear explanations through examples | 282 |
| 3 | Open Teaching Workshop | 274 |
| 3 | Open Building Effective Agents | 267 |
| 1 | Open Lecture 4 the testing effect | 264 |
| 2 | Open Building Effective Agents | 263 |
| 2 | Open Teaching Workshop | 262 |
| 2 | Open Lecture 4 the testing effect | 255 |
| 2 | Open Clear explanations through examples | 253 |
| 2 | Open Practice Fieldbook | 251 |
| 3 | Open Practice Fieldbook | 241 |
| 2 | Day2 rate seeded Agents Good | 238 |
| 4 | Open Teaching Workshop | 235 |
| 1 | Open Practice Fieldbook | 216 |
| 1 | Save recall | 213 |
| 1 | Good then next exercise | 210 |
| 4 | Building Effective Agents: already-enriched check (CLI) | 162 |
| 2 | Finish to recall | 96 |
| 1 | Fact Check | 83 |
| 2 | Open chapter recall | 78 |
| 3 | d3-agents-edited Check | 68 |
| 2 | Finish to recall | 67 |
| 1 | Open prequestions | 66 |
| 1 | Finish to recall | 65 |
| 1 | Agents Finish opens recall | 54 |
| 1 | Review Lecture while drafting | 53 |
| 1 | Finish to recall | 51 |
| 3 | Open Practice Fieldbook | 50 |
| 1 | Agents quiz Check first response | 34 |
| 1 | Agents Continue to quiz | 25 |

## Test limits and cleanup

- The supplied habit seed had no running enrichment job while its reader said Writing prequestions; it still had no questions after a measured 90-second wait. Treated as a seed/setup limitation, not a new product defect. The lecture’s explicit Write them control completed normally. The habit source was not one of the five completed targets.
- The first fieldbook’s chapters were shorter than the chapter-recall threshold. Code inspection showed the 500-word rule in `Margin.tsx:16`; the separate Teaching Workshop fixture supplied a 616-word first chapter. No missing short-chapter prompt is reported as a bug.
- Some early screenshots caught an ending mid-animation. Saved receipts were independently reconciled; the Day 2 bonus ending was also captured settled. No claim that every animation frame was audited.
- Wrong selectors, the 120-second wait for already-finished but folded prequestion rows, and command-input setup errors were harness time and are excluded from product findings and foreground-wait totals.
- One initial noninteractive driver remained connected and idle after its input closed. This temporarily exceeded the requested one-context limit, with two owned pages total. It was terminated through its own execution session; all retained journeys used one active context/page. The active page/context was then closed and its driver exited. No shared browser or server was launched, restarted or stopped.
- No repository test suite or fixes were run. No tracked repository files or other testers’ folders were changed. The final tracked Git status was clean; inspected checkout head was `eb9b8836f767acb1be82d3e4f2ed644da6c87980`. All artifacts are in `codex-out/finisher/`; library changes came only through this app’s UI. `~/Ore` and `/Applications/Ore.app` were untouched.
