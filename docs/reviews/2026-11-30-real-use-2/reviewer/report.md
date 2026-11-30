# Reviewer: six-day Mac learning run

Covered November 30–December 5 in the supplied release WebKit app and scratch library: Home, a persistent due backlog, typed Fact answers, real Explain grading on four active days, keyboard/click ratings, Later, exercise corrections and reopening, source visits, real Ask replies, five rating undos, interrupted sessions, a deliberately failed rating, and quick quiz. Day 2 reached 45 minutes, Day 3 was entirely skipped, and Day 6 reached five minutes. This focused on daily review beyond the nine earlier reports and F982–F995. No imports, phone, native macOS shortcut/window lifecycle, exhaustive AI quality evaluation, or pure visual taste checks. Day 1's queue had no Explain exercises; that part was not completed that day. Two reproducible findings follow, grouped from [the friction log](log.md).

## Findings

### 1. Reading a source opened from Review advances the review-only goal

**S2 · Mac · Reproduced 2/2, on two separate days.** The largest repeatable cost: two minutes spent understanding the source can count as two minutes of review, prematurely filling the daily goal.

1. Open a fresh Mac page with bridge 1762 and the supplied Tauri mock; start review from Home.
2. Answer an exercise, then click **Open in source** before rating it.
3. Remain in the Reader for two minutes, with the page visible. In this test, advance system time by 120,000 ms with `page.clock.setSystemTime`; do not freeze timers.
4. Use **Back to Review**, then rate the exercise.
5. Read that rating's `elapsed_ms` in this scratch library's review log and compare the day's active minutes before/after.

**Expected:** time in the Reader is excluded from the review-only goal; returning resumes the review timer. **Actual:** the hidden Review keeps timing while the visible Reader is open. On Day 2, exercise `01M8PY47PT0KJYEEEG6S1A3K4F` saved `elapsed_ms:139021` at `2026-12-01T16:02:20.585Z`, including the exact 120,000 ms Reader interval. About 19 seconds of Review therefore added 2:19 to the goal. Day 1 independently saved 215,620 ms including its 120,000 ms Reader interval, then capped credit at three minutes; that rating was later undone. No corrupted due date was observed.

Evidence: [Day 2 Reader](screenshots/d2-reading-in-review.png), [Day 1 Reader](screenshots/d1-source.png), [saved ratings](audit.json), [bridge responses](bridge.jsonl), [final file snapshot](final-files.json). Day 1's undone record remains in the append-only files/bridge evidence, not the effective ratings list.

Suspected cause: `apps/desktop/src/App.tsx:2485` sets the Review's `paused` source; `apps/desktop/src/Review.tsx:354` uses that flag for focus and `:876` hides the review. The timer at `apps/desktop/src/review-session.ts:421` accounts for document visibility, while `:429` computes elapsed time; opening an in-app source does not hide the document. The three-minute cap at `packages/core/src/study.ts:142` limits but does not remove the error. This is adjacent to **F730**, but its fixed hidden/minimized-page reproduction was not rerun and is not claimed to have regressed.

### 2. Quick quiz offers another question just before replacing it with “Goal met”

**S3 · Mac quick quiz · Reproduced 2/2 goal crossings.** A learner starts reading an answerable next question that the app then removes.

1. Open a fresh supplied Mac page as the quick quiz (`__ORE_LABEL='quiz'`, then mock's `quiz-open` event); start below the ten-minute goal with exercises remaining.
2. Answer and rate exercises until the next Good rating will meet the goal. This run used three three-minute ratings and another rating past ten minutes.
3. Rate Good and watch the question and answer field immediately afterward.
4. From the ending, undo the goal-closing rating, answer and rate it again to reproduce.

**Expected:** the goal-closing rating leads to the ending without presenting another exercise to answer. **Actual:** the next question, “Why does it matter: one-time vs subscription?”, appears with an answer field, then disappears into **Goal met**. On the measured repeat, frame samples show the next question at 321 ms and the ending at 1,024 ms: **703 ms** spent presenting an exercise the learner cannot continue. Both crossings showed it. No lost answer or duplicate rating is claimed.

Evidence: [first transient question](screenshots/d5-quick-goal.png), [first settled ending](screenshots/d5-quick-settled.png), [repeat transient question](screenshots/d5-quick-goal-repeat.png), [repeat ending](screenshots/d5-quick-settled-repeat.png), [frame samples](quick-transition.json), [bounded reproduction script](quick-repeat.js).

Suspected cause: `apps/desktop/src/review-session.ts:630` advances the queue inside rating submission; the goal check at `:535` and quick-quiz finish at `:568` follow, and finishing awaits its receipt/today data before showing the ending.

## Known rows seen again

No confirmed exact recurrence of an existing row. F730 is related to finding 1 but concerns a different pause path. F909 held: Day 2's unfinished Explain answer was offered and restored on Day 5, then expanded and graded. The newly fixed F982–F995 areas were not re-reported; most are outside this review journey.

## Where the minutes went

Review is the **app's saved credit**, including the counting defect above. Thinking intervals were advanced with the page clock, so these are simulated daily durations, not 45 wall-clock minutes of uninterrupted human use. Reading and waiting overlap review credit and must not be added to it. Waiting here sums measured real AI completion waits; other navigation/action waits are listed separately below. Unsegmented source visits are explicitly unmeasured; orchestration delays are not attributed to learner work.

| Day | Review credit (m:ss.sss) | Effective ratings | New ratings | Reading | Adding | AI waiting | Quantified loss / miscount |
|---|---:|---:|---:|---|---:|---:|---|
| 1: 2026-11-30 | 6:23.941 | 6 | 0 | 2:00 timed source reading; other visits unsegmented | 0 | 14.936 s | Reading contaminated one rating, later undone |
| 2: 2026-12-01 | 45:00.139 | 16 | 3 | 2:00 timed source reading; other visits unsegmented | 0 | 30.253 s | 2:00 reading included in review credit |
| 3: 2026-12-02 | 0:00 | 0 | 0 | 0:00 | 0 | 0.000 s | No quantified loss |
| 4: 2026-12-03 | 12:30.621 | 6 | 1 | Short source visit; not separately timed | 0 | 23.350 s | No quantified loss |
| 5: 2026-12-04 | 20:02.798 | 10 | 3 | Short source visit; not separately timed | 0 | 24.108 s | 0.703 s unwanted next-question exposure (repeat) |
| 6: 2026-12-05 | 5:03.708 | 6 | 2 | Short source visit; not separately timed | 0 | 20.116 s | No quantified loss |

Day 3 had no app session, reading, adding, or ratings. Day 4 resumed with zero minutes today and existing weekly progress, with no streak loss or punishment. The main app continued beyond the ten-minute goal on Day 2; its ending showed **45 of 10 minutes**, with the ring's white bonus centers. Day 6 showed **5 of 10 minutes**, leaving the goal incomplete. The cart ending was selected through the supplied deterministic random hook; the settled state, ring and controls were inspected, not animation choreography frame by frame.

## Saved-file checks

- **49** successful rating responses matched the saved rating and returned next due time; five were undone, leaving **44 effective ratings**.
- **50** Today responses matched a fresh sum of effective saved elapsed times, capped at three minutes per rating. This verifies arithmetic, not the correctness of what the timer includes.
- **24** queue entries for exercises previously rated in this run matched their latest saved due times. Day 3 had **zero** effective ratings.
- **15** end receipts matched their own effective rating count and first-answer-per-exercise kept count, including Undo history. “Memories kept” is session-specific; the ring is day-wide. Day 2's last session showed nine kept while the whole day contained 16 ratings.
- Main mixed queues after Day 1 put new exercises at positions **5, 10, 15, 20** when enough due exercises existed. Day 1 had 162 due and no eligible new exercises. Source-specific review and short sessions explain the day's differing aggregate new shares; these are not an invariant one-in-five quota.
- A deliberately missed Fact on Day 6 returned after two intervening ratings (and one Later) before the next new exercise; it was not lost into tomorrow's schedule.
- End-screen memory-gain values were compared with receipts (for example Day 2's +5 months corresponds to 142 saved depth days). A complete independent replay of the synthetic seed's FSRS history was not performed; raw stability subtraction alone is not a valid check because the app merges history and caps per-exercise gains.

The next-morning audit below covers **only exercises this run actually rated**, cumulatively, using each day's last effective saved state. It is not a count of the entire seeded backlog. “Following day” means the subsequent 08:00–08:00 window, after its starting instant; absolute due times and exercise IDs are in [the daily ledger](daily-schedule-ledger.json). Later does not create a new saved schedule.

| After day | Distinct exercises rated so far | Due by next 08:00 | Become due during following day |
|---|---:|---:|---:|
| 1 | 6 | 0 | 0 |
| 2 | 22 | 0 | 0 |
| 3 | 22 | 0 | 3 |
| 4 | 28 | 3 | 2 |
| 5 | 38 | 5 | 3 |
| 6 | 43 | 8 | 1 |

Raw evidence: [verification](verification.json), [daily ratings and receipts](audit.json), [final canonical files, read-only snapshot](final-files.json).

## Felt slow

The longest waits were AI replies/grades: **8.654–14.936 seconds**, with visible checking/stop states. Review startup reached **1,933 ms**. All **49 successful ratings** were timed to the next answer field or ending (the quick-quiz transient field counts as the endpoint, not a settled ending): **130–474 ms**, median **247 ms**. Correctly installed early observers on Days 5–6 measured first rating feedback at **2–8 ms** in 18 samples, so the completion times above are not evidence of silent button presses. No confirmed unexplained blank wait over one second is reported.

[Every measured wait, slowest first](felt-slow.md) includes all valid measurements, even sub-100 ms actions. [Raw measurements](timings.jsonl) retain the superseded Day 1 Ask sample for audit; it is excluded from the appendix and sums. Earlier key-feedback probes missed the app's capture handler and are excluded from first-feedback claims. Failed selectors and driver timing mistakes are harness errors, not findings.

## What passed

- Typed Fact answers revealed comparison text and accepted learner-chosen ratings by keys and clicks.
- Five real Explain answers across Days 2, 4, 5 and 6 graded with visible progress; no plainly misleading grading was observed in these examples.
- One real Ask reply per active day stayed attached to the exercise and could be closed to resume review.
- Exercise corrections saved and survived reopening on each active day.
- Later advanced review without adding a rating; opening a source and returning preserved the exercise.
- Five rating undos removed credit and schedule effects; rerating saved a single effective result.
- A failed rating showed an error and retained the answer; retry after clearing the failure saved once.
- Interrupted main and quick sessions could be resumed; a multi-day Explain draft restored correctly.
- Quick quiz stopped at the daily goal and allowed Undo, apart from the transition in finding 2.
- Forward day changes reset today's minutes, kept prior progress, and changed the due queue; the skipped day added no penalty.
- The long day's ending displayed 45 minutes and bonus progress; the short day's ending displayed five minutes and an incomplete goal.

## Test limits and cleanup

Checkout observed at start: `1fc3f64a36a738c85cc2ec276892d1944978efd2`; at completion: `e0b506b62ee409cfc6cc0c361864cf2dd8982d43` (advanced externally during the shared run). The served bundle was supplied by the harness; its exact build commit was not independently identified. Source references are suspected causes from the inspected checkout, not a bundled-source proof. All work products are in `codex-out/reviewer/`; the scratch library was changed only through the supplied app. No tracked repository changes, personal library/app access, server starts, watchers, or browser launches. Main and quick pages were replaced in the owned active context, which was closed at the end.

Setup exception: an initial non-interactive Node driver lost its input before cleanup and left a read-only Home connection. The replacement driver performed the journey. An attempt to terminate the positively identified initial process was denied by the sandbox, so cleanup of that first connection could not be confirmed. The supplied WebKit server and other testers' connections were left alone. This is a harness limitation, not an Ore finding.
