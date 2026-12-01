# Dayrunner — seven daily sessions

Used the supplied WebKit release Mac app on December 1–7, with the separate iPhone copy on December 2 and 3. Covered Home, all-skills review, Later, Again/relearning, typed Facts, a corrected short Fact with a second try, six real Explain grading requests, learner-chosen ratings, goals and bonus rings, session endings, Learning’s stats, reading, day-three Review/AI settings, a failed rating save, and a failed Fact check. Recorded **84 Mac ratings and 15 iPhone ratings**. The seed’s generic Facts were often revealed and self-rated; controlled grading checks sometimes used the stored answer verbatim. This tests the daily workflow and saved state, not learning efficacy or broad AI answer quality. Skipped imports, diagrams (none encountered), native Mac/iOS lifecycle, missed days, and visual taste. Per-job AI changes were blocked by the supplied override. The shared-context clock limitation is documented below. Findings derive from [log.md](log.md).

## Findings

### 1. An unavailable Fact check calls a correct paraphrase a mismatch — F1025 failure-path gap

**S2 · Mac · 2/2 independent failed checks on Day 7, with a fresh page/session before the repeat.** A temporary grading failure becomes an assertion that the learner’s answer is wrong. The learner must correct wording or reveal the answer; nothing says that the check could not run.

1. From a fresh Mac page, open a source containing a short Fact. This run used the source **Why the forgetting curve matters more than you think**, with a learner-edited question, **“In a forgetting curve, what declines over time without retrieval?”**, and answer **“Retention”** (a period was added before the repeat).
2. Choose **Review this source**. If it was just reviewed, choose **Practise anyway**. Enter **“Memory retention”** and choose a confidence level.
3. Inject the supplied failure hook: `window.__ORE_FAIL = { grade: "ETIMEDOUT" }`. Press **Check**.
4. Observe the reply, then remove the failure hook. For the independent repeat, complete the first review so its answer draft clears, reload, and practise the source again.

**Actual:** within **39 ms**, then **38 ms**, the app says **“Not a match. One more try.”** The grading failure is never shown, and there is no retry for the failed check. Both answers express the short answer’s meaning. No rating is automatically recorded. After removing the hook, the real grader accepted **“Retention of learned information”** with AI rating **4**; that successful check took **8,293 ms**, and the learner chose **Good**.

**Expected:** distinguish an unavailable semantic check from an incorrect answer. Preserve the answer, say checking failed, and allow retry or comparison/self-rating without spending the learner’s second try.

**Evidence:** [first failure](d7-fact-grade-failed-1.png), [fresh-session repeat](d7-fact-grade-failed-2.png), [real grading control](d7-fact-real-check.png), [grade results](grades.json). Both failures were deliberately injected; this is not a claim that two real network failures occurred.

**Suspected cause:** `apps/desktop/src/Review.tsx:440–454`. The catch discards the error, leaving `means = null`; `(means ?? 0) < 3` then enters the short-answer mismatch branch. The 12-second fallback also returns null, but this report’s two confirmations cover command failure, not a separately timed-out grader.

**Suggested fix:** keep “unavailable” separate from a low grading result. On failure/timeout, show a retryable check error or the answer for self-rating, and enter the second-try branch only after a usable check actually identifies a miss.

## UX misses

### Start review asks for the same selection every morning

**Where:** Home → review, all seven Mac days. **Cost:** two presses before starting, although the all-skills choice stayed unchanged. I expected Start review to resume that choice. The picker is useful when changing scope, but it interrupts the default morning path. Consider starting the saved selection directly and making scope selection a separate adjacent action. This is a workflow suggestion, not a claim that the intentional picker violates a settled rule. [Repeated picker](d7-start-picker.png).

## Known rows seen again

- **F1025:** its visible symptom—correct alternative wording called a mismatch—returns when the Mac’s semantic check fails. Treat this as an uncovered failure path, not proof that its successful-grader fix regressed. No new F-new identifier was assigned.
- **F739:** saved ratings have the intended simulated dates. The shared-context clock problem below is harness behavior, not a recurrence of the bridge bug.
- **F996:** two minutes in Open in source were excluded from review time; the return plus a 60-second study interval saved **60,844 ms**.
- No other fixed row is claimed to have recurred. Explicitly excluded open rows were not refiled.

## Daily reconciliation

Home due counts come from the hint/data behind Start review; Home visibly began at **0 minutes** each day. Due-from-files includes scheduled exercises plus eligible new allowance. Post-goal minute labels round to the nearest minute; raw saved credit is shown separately.

| Day | Due: files / Home | Home minutes at open | Ratings | New seen/rated | Saved review / goal | Final ring | Learning level |
|---|---:|---:|---:|---|---|---|---:|
| 1 · Dec 1 | 162 / 162 | 0 | 10 | 0 | 12.914 / 10 | 13 min; bonus | 2 |
| 2 · Dec 2 | 163 / 163 | 0 | 12 | 3 verified; exposure gap* | 11.937 / 10 | 12 min; bonus | 2 |
| 3 · Dec 3 | 156 / 156 | 0 | 29 | 5 | 19.201 / 5 | 19 min; bonus | 2 |
| 4 · Dec 4 | 130 / 130 | 0 | 7 | 1 | 7.251 / 5 | 7 min; bonus | 2 |
| 5 · Dec 5 | 129 / 129 | 0 | 10 | 2 | 7.142 / 5 | 7 min; bonus | 2 |
| 6 · Dec 6 | 124 / 124 | 0 | 7 | 1 | 7.198 / 5 | 7 min; bonus | 2 |
| 7 · Dec 7 | 123 / 123 | 0 | 9 | 1 | 9.718 / 5 | 10 min; bonus | 2 |

*Day 2: three distinct new exercises were observed and rated, including one in source-specific review. The next source exercise appeared before leaving but its identity/New label was not recorded; its new status is inferred from that source’s remaining drafts. Exact total visual exposure is therefore **not certified**. On other days, observed distinct New exercises equal the rated count. This is a coverage limit, not an app-number defect.

Day 3 opened under the old ten-new allowance, then changed to **5 minutes / 5 new exercises**. Home immediately showed **0 of 5**. Exactly five new exercises entered across **29 ratings**; subsequent days reset their allowance. Day 2’s source-specific review is deliberately outside the main queue’s daily cap. Day 7 includes the seven-rating morning plus two one-rating verification sessions.

The end ring counts the day, while “memories kept” counts the session. Recorded nonempty receipts, in daily order: **8; 10 + 2; 27; 7; 10; 7; 7 + 1 + 1** memories kept. All **11** saved end receipts, including one empty verification session, match independently counted reviews, first-answer memories kept, and capped/rounded memory-day gains. Learning stayed at level 2; its displayed cut-gem counts after the morning sessions were **23, 25, 29, 31, 34, 35, 36**.

Phone copy, separate from Mac settings and progress:

| Day | Due at open from files | Home | Ratings | New rated | Saved minutes | End ring | Learning level |
|---|---:|---|---:|---:|---:|---|---:|
| 2 | 172 | 0 of 10 | 7 | 1 | 11.131 | 11 min, bonus | Not separately opened that day |
| 3 | 168 | 0 of 10 | 8 | 1 | 12.722 | 13 min, bonus | 2 |

The phone’s hidden due count was not captured from its internal Today reply, so only file-derived opening due is certified there. Its own IndexedDB review rows supplied the saved-data check; the Mac library was not used as its post-review state.

**Audit:** **84/84 Mac** and **15/15 phone** due dates match independent ts-fsrs replay from the full canonical history. **63 captured Mac Today responses** match effective saved minutes/new counts and the Learning level, using request chronology as well as timestamps. Every seven-day opening due count matches. [Verification](verification.json) · [Rating ledger](ratings.tsv) · [Daily snapshots](daily.json).

## Settings and coverage limits

- Day 3’s model pick saved as `models.codex: gpt-6.2-sol` and remained after a fresh-page Day 7 return. The provider clearly says **“Set to codex by ORE_AI in the app’s environment.”** [Day 3](d3-ai-override.png) · [Day 7](d7-ai-persisted.png).
- All four **By job** menus are disabled under ORE_AI on both visits. D356 deliberately makes that override decide every job. A job-specific save/show round trip **was not possible in this supplied configuration**; I did not remove the override, use another vendor, or edit settings files behind the app.
- One context was kept active at a time, with at most two pages. Before adding the phone, the original Mac-only context was closed and replaced with a touch-capable context. Its shared clock meant setting phone mornings also moved the Mac clock within the same date on days 2 and 3. This **did not satisfy the intended strictly forward page-clock procedure**, although no Mac rating timestamp reversed and all ratings stayed on the intended date. Clock-sensitive read checks account for what existed when each response was captured; this run does not certify independent concurrent device clocks.
- Six Explain requests ran; one Day 7 answer was rated while checking was still in progress. Five completed Explain feedback views were inspected. Full AI wait timing was not instrumented for every Explain. Seeded prose was not treated as real instructional truth.
- No seven-day human-duration claim: study intervals were advanced with setSystemTime; live timers and AI remained running. Real orchestration time while an exercise was visible also contributed to saved capped review time. No clock.install was used.

## Where the minutes went

Review is saved credit, including clock-compressed study intervals; reading is the explicitly advanced reading interval. UI waits are measured real durations and can overlap review credit, so columns must not be added. Unmeasured complete Explain waits are additional. Adding was not part of this targeted run. Driver troubleshooting and code inspection are excluded from learner time.

| Mac day | Review | Timed reading | Adding | Sum of measured UI actions | Lost / extra work |
|---:|---:|---:|---:|---:|---|
| 1 | 12.914 min | 1 min | 0 | 7.285 s | No lost saved work observed |
| 2 | 11.937 min | 1 min | 0 | 10.701 s | No lost saved work observed |
| 3 | 19.201 min | 1 min | 0 | 26.504 s | Second tries and rating confirmations; no loss |
| 4 | 7.251 min | 1 min | 0 | 6.423 s | 1 retry after injected disk failure |
| 5 | 7.142 min | 1 min | 0 | 7.702 s | No lost saved work observed |
| 6 | 7.198 min | 3 min | 0 | 5.877 s | No lost saved work observed |
| 7 | 9.718 min | 1 min | 0 | 15.587 s | 2 extra checks from false mismatch; no lost saved work |

Phone review: **11.131 min** on Day 2 and **12.722 min** on Day 3; no separately timed reading/add block. No saved rating or source was lost.

## Felt slow

The slowest retained measurements were **12,291 ms** and **9,231 ms** for Day 1 Fact grading commands, **8,293 ms** for Day 7’s successful paraphrase check, **7,632 ms** for Day 2’s Explain grading command, and **7,630 ms** for Day 3’s wrong short Fact check. Ordinary Mac start-to-answer runs were **887–1,454 ms**; phone rating-to-next-answer samples were **97–130 ms**. Checking/loading feedback was visible; these are not all silent waits or separate bugs.

[Every retained wait, slowest first](felt-slow.md) lists all **211** measurements, including subsecond actions. It states which endpoint each timer measures. Repeated driver-selector timeouts and the fixed nine-second screenshot observation window are excluded.

## What passed

- All 99 saved due dates match full-history ts-fsrs replay; inspected learner choices remain the recorded ratings.
- All seven Mac opening due counts, daily totals, and inspected Learning levels reconcile.
- All 11 Mac ending receipts match saved review counts, kept memories and memory-day gains.
- The main review continues beyond the goal and all seven endings retain bonus progress.
- Day-three goal/new-limit changes apply immediately and persist on later dates.
- Later does not rate an exercise; Again returns a relearning pass; a genuine wrong short answer receives one second try.
- Typed exact Facts check quickly; real Explain feedback permits changed marks and learner-chosen ratings.
- A failed rating save retains the exercise and retry saves once.
- Reading opened from review adds no review credit.
- The separate phone copy retains both days’ ratings and supports typed/self-rated review without AI.
- The Codex override is explicit, the default model persists, and the run never changes providers.

Only this tester’s output folder received authored files. Library changes went through the supplied app. No repo source edits, commits, server/browser launches, personal-library access, or installed-app changes. All owned pages and the context were closed. Tracked repository status is clean.
