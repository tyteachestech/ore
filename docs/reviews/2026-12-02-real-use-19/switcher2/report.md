# Switcher2 — five days across windows and phone

Ran five compressed learning visits on December 3–7, 2026, in the supplied WebKit release builds: two Mac pages sharing `switcher2`, then one retained 390×844 touch-enabled phone page on its independent copy. Covered split reviews, a highlight made in one Mac page and noted in the other, source notes, rename/archive/restore, skill filing, interrupted writes and checked answers, two authored Markdown imports, and the F1189 table-exercise retest. **One new S2 bug reproduced on two sources; one separate handoff UX miss. No new phone bug.** These were short scripted visits, not five uninterrupted 10–60 minute sessions. Screened the earlier report findings and registry, especially the prior conflict and table reports. Skipped real device sync, native iOS keyboard/selection/lifecycle, missed-day recovery, daily-limit saturation, goal/bonus-lap boundaries, Finish quizzes, tutor conversations and diagrams (none encountered). [Friction log](log.md) · [all timed actions](felt-slow.md).

## Findings

### Making table exercises before classification leaves them outside their source’s skills

**S2 · Mac · 2/2 sources, four cells.** The exercise is saved and can be reviewed from its source, but it does not join the skill that the source is subsequently filed under. A learner reviewing that skill misses the exercises just made for it. There was no injected delay or failure in either occurrence.

1. From a fresh Mac page, add an authored Markdown source without choosing a skill. These examples are [Language workshop field guide](inputs/language-field-guide.md) and [Workshop exit tickets](inputs/workshop-exit-tickets.md).
2. While **Writing prequestions…** is still shown, right-click two value cells and choose **Make an exercise of this cell**. The first source used C/Resource tool and C++/Resource tool; the second used Recall/Evidence and Transfer/Evidence.
3. Let the real AI finish. The first source becomes **Teaching**; the second becomes **Teaching + Learning**.
4. Reopen the source in the other Mac page. Check **Source actions → Edit exercises…**, then the assigned skill’s **Edit exercises…**.
5. Read the source and exercise files to reconcile what was saved.

**Actual:** both source exercise lists contain their two table exercises. Their files kept `skills: []` after classification. The first pair still had no skill during Day 3 review; its saved session receipts recorded the kept skill as `""`. The second pair was absent from Learning’s Exercises sheet even while Learning listed their source. Manually adding Learning to the first source on Day 5 propagated that added skill to its exercises, but did not backfill Teaching, the skill assigned earlier by enrichment.

**Expected:** a table exercise that inherits its source’s classification should receive the classification when it finishes. The timing of a learner’s first cell action should not determine whether their skill review includes it.

**Evidence:** [first source and distinct exercises](d1-distinct-cell-exercises.png), [first source with its Teaching classification after rename](d2-rename-followed.png), [first exercise still without a skill in review](d3-already-rated-still-new.png), [second source while classification runs](d5-exit-ticket-source.png), [second source classified](d5-exit-ticket-classified.png), [its saved exercises](d5-exit-ticket-exercises.png), [Learning’s exercise list](d5-learning-exercises-missing-table.png), [second source and both exercise metadata records](classification-evidence.json). The first source’s original unfiled state is also corroborated by the Day 3 `kept_skills` receipts in [audit.json](audit.json). Its current files reflect the later manual Learning filing; they were not reset for the report.

**Suspected cause:** `packages/core/src/cell.ts:31` copies the source’s skills only at creation. `packages/core/src/ai/enrich.ts:283–305` later adds skills to the source without updating existing cell exercises. The skill sheet requests exercises by their own skill membership (`apps/desktop/src/Exercises.tsx:30`).

**Suggested fix:** when initial enrichment assigns skills, also update existing table exercises that still carry the inherited pre-classification skills. Preserve any explicit exercise classification the learner has changed since creation.

## UX misses

### A started exercise gives no warning that another window already rated it

**Mac shared-library handoff · 2/2 started cases, on Days 1 and 3.** Keeping an unfinished answer is useful. Keeping it without explaining that the other window already completed it makes the handoff ambiguous and can cause a second rating.

1. Open a due exercise in two fresh Mac pages on the same library.
2. Reveal or check its answer in page B, leaving it at the rating step.
3. Rate it in A. Return to B after an absence long enough to trigger the app’s refresh.
4. B still shows the old checked exercise and accepts another rating. In the Day 3 trial it also still said **New**, although A had already completed its first review.

The Day 1 trial reached the same started state by revealing B’s answer after A’s rating but before B’s explicit return/focus reconciliation. The Day 3 trial checked B before A rated. Both accepted the second rating. Untouched exercises were correctly removed on return in **two controls**, Days 2 and 4.

**Cost:** two extra review-log entries. Day 1’s later Again changed the exercise’s due date from Dec 9 to Dec 5; Day 3’s second Good changed the new C exercise from Dec 8 to Dec 9. These are real schedule changes, not just duplicated screen text. The elapsed times include controller activity, so they are not claimed as minutes a person necessarily wasted.

**Expected/change:** preserve the unfinished answer, but say **Reviewed in another window** and offer to move on or deliberately keep this additional attempt. Refresh the New label and schedule information. This can be contextual feedback only when a conflict exists.

**Evidence:** [Day 1 stale exercise](d1-b-stale-review.png), [Day 1 after the second rating](d1-b-after-duplicate.png), [Day 3 still labelled New](d3-already-rated-still-new.png), paired records in [audit.json](audit.json). `apps/desktop/src/Review.tsx:266–273` deliberately keeps started work, and `apps/desktop/src/review-session.ts:402–405` retains that first queue entry. This is a UX gap in that protection, **not a claim that the untouched-exercise F173 fix regressed**.

## Known rows and requested retest

No confirmed recurrence of a fixed finding.

- **F1189 passed:** C and C++ created separate exercises with separate saved row identities. Both questions were manually reworded, saved, and reopened after reload. Repeating the cell action refused with **that cell already has an exercise**, **2/2 cells**. No duplicate was written. [C refusal](d2-c-refused.png) · [C++ refusal](d2-cpp-refused.png) · [saved questions and identities](audit.json). Both reworded questions subsequently appeared in review and accepted their own answers.
- **F173 untouched-review control passed 2/2:** an exercise rated in A left B’s queue on return when B had not started answering it. The started-case UX above is separated explicitly.
- **F1183 passed on phone:** reloading a checked Fact automatically restored its answer and rating buttons; it was rated once without checking again. [Restored check](phone-d5-check-retained.png).
- Failed Mac source-note writing survived leaving the source and reloading, then saved after recovery; no F1013 recurrence. [Recovered note](d4-failed-note-recovered.png).
- Phone highlight-note writing survived reload with its popup open; the exact sentence returned on reopening. [Retained note](phone-d2-highlight-note.png).
- Known phone limitations, including long review content requiring scrolling, were not promoted to new findings. Native keyboard overlap was not tested.

## Saved days, ratings and endings

[Mac audit](audit.json) and [phone audit](phone-audit.json) reconcile **11 Mac ratings and 5 phone ratings**, excluding seed history. The phone audit reads the page’s IndexedDB file records; its disk seed is not treated as the saved phone state. There is no Mac/phone sync claim.

All **16 saved scheduling transitions** match an independent `ts-fsrs` calculation from their saved preceding state: **zero differences**. [Verification](schedule-verification.json) · [read-only verification script](verify.cjs). The unfiled table exercises used the default P2 retention until manual filing under Learning/P1. That change replays scheduling: the C++ exercise’s Dec 7 return, earlier than its original Dec 8 receipt, was expected after filing, not a date bug.

The page dates reached the review records on all five dates, and next-day Home reset its daily credit. Day 3’s C exercise has only one `finishing` record despite being rated in both Mac sessions; the two distinct table exercises account for two new exercises, not three. This was not a saturation test of the daily new-exercise limit.

Each ended session’s receipt matches the ratings made in it. Settled phone endings showed one memory kept each day and **Under a minute today**, matching their file totals. Settled Mac endings captured on Days 4 and 5 showed the day’s minute totals and one memory kept for the respective session. The first three Mac ending screenshots were taken during the animation: their final on-screen counts were not fully captured, so only their saved receipts are certified. A receipt’s kept count is session-wide; the ring’s minutes are day-wide.

## Where the minutes went

Review below is **saved credit**, not wall-clock human work time. It includes time spent operating the controller while Review remained visible and is capped at three minutes per rating. Reading, writing and adding were not continuously timed. Timed intervals overlap those activities and must not be added to the review totals. Deliberate end-animation waits and failed selector attempts are excluded from app latency claims.

| Day | Mac credit / ratings | Phone credit / ratings | Reading and writing | Adding | Retained timed intervals, both devices | Lost or extra work |
|---|---:|---:|---|---|---:|---|
| Dec 3 | 2:59.027 / 2 | 0:09.966 / 1 | Retrieval source, cross-window highlight/note; phone highlight; unmetered | Mac guide, 818 ms to table | 16.365 s | One extra rating; first pair of table exercises left unfiled |
| Dec 4 | 0:17.951 / 2 | 0:10.632 / 1 | Rename and retained notes on each platform; unmetered | None | 1.378 s | No lost writing; C/C++ duplicate attempts refused |
| Dec 5 | 1:13.094 / 3 | 0:42.543 / 1 | Resource guide note, archive/restore; phone archive; unmetered | None | 1.031 s | One extra rating; started exercise still said New |
| Dec 6 | 1:00.427 / 2 | 0:30.363 / 1 | Real Mac Explain, failed note recovery; phone self-check and restored note; unmetered | Phone guide, 100 ms to table | 11.811 s | Injected failed save recovered; no lost note |
| Dec 7 | 1:34.179 / 2 | 0:52.855 / 1 | Skill filing, table checks, checked-answer interruption; unmetered | Second Mac source, untimed | 12.259 s | Second source’s two exercises left outside its skills |

Total saved credit: **Mac 7:04.678; phone 2:26.359**. No claim of five full-length study sessions.

## Felt slow

[Every retained measurement, slowest first](felt-slow.md). The longest were real Mac checks: **12.259 s**, **11.612 s**, and **11.368 s**. The first two are bridge durations; the third measures press through rating controls. The phone opened in **1.155 s**, and all other retained completed actions were under one second. These waits did not establish a repeatable silent wait over one second. First visual acknowledgment at 100 ms was not comprehensively instrumented, so completion duration alone is not used to claim a missing pressed/wait state.

## What passed

- Five dated visits on each platform kept ratings on the intended dates and reset daily credit.
- Untouched review queues reconciled ratings from the other Mac window, twice.
- Cross-window source highlighting and highlight-note writing retained both changes.
- Source-note text, rename, archive, restore and manual skill filing persisted through the observed handoffs.
- F1189 refused both reworded cells and kept C/C++ separate; their answers and review identities survived.
- Real Mac checks retained the learner’s rating and AI provenance; the observed Explain feedback was accurate.
- Phone Explain clearly requested self-marking because AI checking runs on Mac.
- Phone checked-answer reload, renamed source, archived/restored source note and imported table survived on the retained page.
- All 16 recorded scheduling transitions matched `ts-fsrs` with the applicable retention.

## Boundaries and cleanup

All direct writes are under `codex-out/switcher2`; library changes went through the app. No product-file edits, commits, pushes, builds, server starts/stops, installed-app access or personal-library access. No native simulator was launched. Screenshots are 2×.

The main driver used at most two Mac pages, closed both, and replaced its context with one touch-enabled phone page. **Setup mistake:** an initial noninteractive driver had closed stdin and left an idle Mac page connected during the journey, exceeding the requested one-context limit. It was identified as this tester’s own process and stopped via its exec session at cleanup; both driver connections were then verified gone. No other tester process was stopped. Accordingly, latency measurements are observations under this run’s load, not performance benchmarks.

All owned pages, contexts and drivers are now closed. Non-image artifacts remain below the 200 KB limit. Native touch selection was not certified: a DOM Range established the phone highlight selection; subsequent actions used taps. Incorrect selectors, hidden underlying Home controls, and early animation screenshots are excluded from findings.
