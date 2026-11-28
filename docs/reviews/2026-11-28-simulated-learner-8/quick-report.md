# Quick quiz — five-day learner run

Used the supplied release Mac page in WebKit for **November 28–December 2, 2026**, at **1280×800 with 2× screenshots**, against only `codex-out/libs/quick`. The copied library contained **67 sources and 38 exercise Markdown files**; both counts stayed unchanged (additional `.variants.jsonl` files are remixes, not new exercises). Covered 18 quick-quiz showings, usually three ratings per burst, interrupted answers, main Review alongside the quiz, each window’s Undo, four real Explain checks, two injected rating-save failures, goal/caught-up endings and daily rollover. There were **43 saved ratings, three Undos, and 40 effective ratings**. **One S2 finding: a cross-window recurrence of F851. No observed rating loss, duplicate write or crash.** Read the prior run 6/7 reports and relevant known findings; focused on shared review history rather than their reading/import/tutor paths. Skipped iPhone, native shortcut/menu-bar/focus behavior, imports, source reading, new captures, visual taste, missed calendar days and full-size native quick-window layout. Day 4 exhausted its available exercises after two rated quick bursts; other showings were interrupted/empty visits. [Friction log](log.md) · [audit](audit.json) · [all measurements](felt-slow.md).

## Findings

### 1. A short day becomes completed overnight after Undo in the other window

**S2 · Mac · Cross-window recurrence/extension of F851, fixed #580. Reproduced 2/2 on separate days.**

**Learner cost:** I corrected a rating, saw that the day was short, then returned to a completed-day mark without doing another exercise. The current goal, saved ratings and historical habit display disagree. The recorded rating really is undone; this finding concerns completion credit, not a lost Undo.

1. From fresh main and quick pages on the same library, use a day with exercises available and a 10-minute goal. In the browser harness set the quick page’s `window.__ORE_LABEL = "quiz"` before loading the supplied mock and open it with `window.__emit("quiz-open")`.
2. Start main Review, answer one exercise, and leave that session available.
3. Review the remaining available exercises in short quick-quiz bursts until its end says **All caught up · today counts**, while the day remains below ten minutes. Close the quiz. The harness must deliver the native `quiz-closed` event to main explicitly; this limitation is not the finding.
4. In main, use **Undo last rating** (or Command-Z) on its own rating. Leave Review. Verify the undone exercise is due again and Home now shows a short day.
5. Move the continuing page forward to the next day, 08:00 local, with `page.clock.setSystemTime`, then reload. Open Home and inspect yesterday’s mark.

**Expected:** the previous day remains short: Undo removed the rating needed to be caught up, and its remaining review time is below the goal. **Actual:** another session’s old `caught_up: true` receipt still gives that day historical completion credit.

**First occurrence, Day 2 → 3:** main’s rational-action rating (`01M78B5FPAPFE3D0TXK4EDCZF7`) was undone at `2026-11-29T16:23:10.868Z`. Quick session `01M8M1SSMWGJGDANYJ6A94K07K` had already recorded `caught_up: true`. The day had **401,381 ms** of effective review after Undo. The next morning `days_met` rose from **2 to 3** despite no new rating. The late Day 2 Today response was taken before that Undo completed and showed 412,294 ms; the audit evaluates each response at its own request time, rather than treating it as the final total.

**Second occurrence, Day 4 → 5:** main’s sponsor-accuracy exercise (`01M82YJ7K7B8YFPGXQTQDNJ611`) was restored by Undo. Home and `today` correctly showed **134,341 ms, `met:false`, `caught_up:false`, `due:1`, December 1 `status:"short"`**. On December 2, that exact **134,341 ms** became `status:"met"`; `days_met` rose from **3 to 4**. Home’s accessible weekly description became **“1 of 7 days met this week, 1 part done”**. The Tuesday dot was filled rather than half filled.

**Evidence:** [caught-up ending before Undo](day4-caughtup-before-undo.png), [same-day short Home after Undo](day4-home-short-after-undo.png), [next-morning filled Tuesday](day5-home-yesterday-wrongly-met.png), [compact before/after data](completion-credit-evidence.json), [Day 4 files](day4-final.json), [all final review/session records](final.json). `events.jsonl` includes the window, UI-generated command and response for each operation.

**Suspected code:** `packages/core/src/today.ts:180` builds historical caught-up days from any remaining caught-up session receipt; `:182` treats that as sufficient for completion. `packages/core/src/sessions.ts:94` invalidates the reopened session’s ending, and `apps/desktop/src/review-session.ts:606` reopens the session whose rating is undone. Neither invalidates the other window’s earlier caught-up receipt. F851’s own-session repair therefore does not cover this path.

## Known rows and recent fixes

- **F851:** completion-credit symptom returned across two sessions; detailed above, not presented as an unrelated new bug.
- **F901 / #604:** Home initially focused Start review in this run; the recorded active element and Day 5 screenshot confirm the usable keyboard location. Palette-opened reader return was outside scope.
- **#600:** no applicable tutor/import/phone regression was exercised in this quick-quiz-only journey. No blanket claim that its fixes held.
- **F739:** page dates, daily zeroing and saved next-due dates followed the moved days on Days 2–5. Day 1 has a disclosed harness clock error below and is excluded from chronological scheduling verification.
- **F877:** Day 4 showed 2 minutes for 2:14.341; Day 5 showed 5 for 5:03.673. No rounding-to-goal recurrence in these samples.
- **F796:** the first interrupted typed answer returned verbatim and carried its saved active time. On Day 2 a due retry came before the interrupted JSON answer; the initial empty answer field belonged to that different exercise, not a demonstrated lost draft.
- **F660:** not reproduced or disproved. The run did not force a native close before a rating write reached storage.
- Specified open visual/timing rows were not promoted into findings. No native Quit, Dock or menu claim is made.

## What passed

- **43/43 rating responses** matched exactly one saved review with the requested rating, session, elapsed time and next due date.
- **22/22 ended session receipts** had the correct reviews and memories-kept counts at the moment of ending. Hard counts as kept; Again does not.
- **33/33 Today minute responses on Days 2–5** matched effective saved ratings at the request time, with the three-minute cap per rating.
- **162/162 returned due entries checked on Days 2–5** had due dates matching effective saved review history, or no due date for an unseen exercise. This checks returned entries, not an independent rebuild of queue ranking.
- Quick ratings removed the corresponding untouched exercise from main Review after the relayed close event.
- Quick Undo targeted its own earlier rating even after main had rated another exercise; main Undo likewise left the quick ratings intact. Quick Undo took **288 ms** to restore its question.
- Closing before a rating preserved the first typed draft; reopening after a gap did not count that closed interval as review time.
- Two injected save failures preserved the current exercise and saved no rating until retry. Day 3’s error appeared in **214 ms**.
- Ordinary quick exits below the goal closed without an end screen, as D76 specifies. Goal closure produced “Goal met”; the exhausted Day 4 burst showed one memory kept, matching its receipt.
- All four real checks exposed the answer and rating controls while checking; the three instrumented AI calls showed wait feedback and completed. No plainly misleading AI answer was established.
- The new-exercise limit was reached at ten on Day 2; after Undo, nine first reviews remained effective. Daily starts reset minutes and new-today counts. No duplicate credit for a single successful rating was found.

## Daily file audit

| Day | Opening queue | Quick showings | Effective ratings | Effective first reviews | Credited review time |
|---|---:|---:|---:|---:|---:|
| 1 · Nov 28 | 12 | 3 | 8 | 5 | 677,726 ms · 11:17.726 |
| 2 · Nov 29 | 10 | 5 | 10 | 9 | 401,381 ms · 6:41.381 |
| 3 · Nov 30 | 10 | 3 | 9 | 6 | 320,262 ms · 5:20.262 |
| 4 · Dec 1 | 5 | 3 | 4 | 4 | 134,341 ms · 2:14.341 |
| 5 · Dec 2 | 7 | 4 | 9 | 0 | 303,673 ms · 5:03.673 |

Showings include interrupted or zero-rating openings, not only completed bursts. Counts include main ratings and subtract all three Undos. Total effective credit: **1,837,383 ms (30:37.383)**. Due queues changed during a day as scheduled times arrived; the opening queue is not a cap on that day’s ratings. `audit.cjs` reads only the assigned library and produces the per-rating, per-receipt, per-due-entry and per-Today comparisons in `audit.json`. Exercise Markdown files keep their original draft state; effective state and schedules come from replayed review logs, as specified in `docs/SPEC.md`.

## Where the minutes went

Review below means **credited simulation time**, not a human-speed benchmark. The run advanced thinking time by 10–30 seconds at many ratings and advanced gaps while the quiz was closed. Orchestration/inspection time with an exercise open can also count, capped at three minutes. Reading and adding were intentionally zero. Service waits can overlap each other and review time; they must not be added to those totals. Lost time from investigating the contradictory day mark was not separately timed.

| Day | Review credit | Source reading | Adding | Measured service time, all calls | Lost / recovery |
|---|---:|---:|---:|---:|---|
| 1 | 11:17.726 | 0 | 0 | Not fully instrumented | Clock/setup and selector debugging excluded; no valid human-time claim |
| 2 | 6:41.381 | 0 | 0 | 18.962 s, including 8.187 s AI | Extra check of Undo and completion credit; duration unmeasured |
| 3 | 5:20.262 | 0 | 0 | 15.886 s, including 9.843 s AI | Injected failure needed retry; 214 ms to error |
| 4 | 2:14.341 | 0 | 0 | 7.619 s | Repeated cross-window Undo; duration unmeasured |
| 5 | 5:03.673 | 0 | 0 | 23.985 s, including 9.651 s AI | False historical mark investigated; injected failure retried |

## Felt slow

The substantive waits were real Explain grading: **9.843 s (Day 3), 9.651 s (Day 5), 8.187 s (Day 2)**, all with feedback. Day 2’s complete input/check-to-checked probe measured **8.276 s** and overlaps the 8.187-second service call. Day 1’s **43 ms** measured initial reveal/controls, not grading completion.

[Every measured action and CLI wait, slowest first](felt-slow.md) contains **45 action probes and 276 command measurements**. Rating probes after the initial Day 1 checks include a deliberate **550 ms observation/confirmation interval**; their 0.572–1.017 s totals are upper bounds and are not reported as app slowness. The extra press over a miss is an intentional safeguard; an automated second press within 500 ms is ignored by design. Selector timeouts, the initial quiz-open event sent before listeners registered, and terminal input truncation are excluded. No confirmed blank wait over one second or unexplained dead press was isolated.

## Harness boundaries and cleanup

The quick quiz uses a window label, not a URL route. `driver.cjs` connects to the supplied WebKit endpoint; no browser/server/watcher was launched. One context, at most two pages, own ports only. Native `quiz-open`/`quiz-closed` events were explicitly relayed because the supplied mock does not relay them between pages. One Day 2 Undo test held both pages available; native focus-driven hiding is not certified.

**Day 1 limitation:** I initially set the clock again when creating main, incorrectly assuming it was independent of quick. Playwright shares that clock across the context, so part of Day 1 moved backwards within the same date. I corrected it forward and used one shared clock thereafter. Day 1’s persisted totals are reported, but its time ordering is excluded from scheduling/continuity claims. Both completion-credit reproductions occurred after this correction, on Days 2 and 4. No `page.clock.install` was used.

Some self-assessed ratings were deliberately chosen after revealing the answer and changing marks to exercise the rating/Undo path; this is not a study of learning outcomes or a grading-quality benchmark. The four typed real-AI answers are saved in the logs. No exact first-feedback latency was measured for every individual press, and no claim of exhaustive responsiveness coverage is made.

Checkout: `34f44a2f0ca6b11a6cf061786881efcebb60fd31`. Only `codex-out/quick/` was written directly; library changes were through the supplied app. No repo source/docs were changed or committed. The pre-existing untracked `docs/reviews/2026-11-28-simulated-learner-8/` was left alone. Owned pages, context, connection and driver process were closed; supplied services were left running.
