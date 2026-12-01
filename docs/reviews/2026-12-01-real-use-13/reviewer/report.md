# Reviewer — seven days of review

Used the supplied release Mac app and iPhone build in WebKit on **December 1–7, 2026**, advancing each device forward with `setSystemTime` before reloads. Covered Facts, real drafted Explain exercises on Mac, hints, second tries, Later, exercise editing and deletion, rating Undo/Redo within and across endings, interruption/reopening, goal crossings and bonus rings, quick-quiz window events, and slow/failed review, session and grade calls. **28 effective Mac ratings and 24 phone ratings; two confirmed findings below.** These were compressed simulated days: some thinking intervals were clock advances, and the seed’s generic Facts were frequently revealed and self-rated. No imports, deliberate reading, diagrams, visual-taste audit, native shortcut certification, sync, skipped calendar day, or phone AI. No remix appeared: the seed had no variants and its Explain exercises only qualified for remix after their second Good on Day 7; their next due was outside the week. The phone seed contained only Facts. These are coverage limits, not passing claims.

## Findings

### 1. After Redo, tapping No idea can undo the preceding rating

**S2 · iPhone · 2/2 controlled repetitions after reloads, plus an earlier matching sighting.** The daily review advances to the wrong exercise and a saved rating is removed when the learner is trying to reveal the next answer.

1. Open the assigned phone page at 390×844 with touch, using the supplied initialization. Start review.
2. Reveal an exercise and rate Good. Tap **Undo last rating**, then **Redo** on the toast.
3. On the next exercise, while the **Rating / Undo** toast is showing, tap the center of **No idea**. The controlled trials waited 650 ms after Redo, so this is not just a transition frame.
4. Observe the question and toast, and inspect the phone’s review journal.

**Actual:** the toast overlaps No idea. At **x=246.7, y=790 pt**, a real coordinate touch returns to the prior question and changes the toast to **Undone: Rating / Redo**. The current answer is not revealed. Both controlled trials went from exercise `…0SMP` back to `…0SMJ`; the journal contains the corresponding Undo records. The resulting screen changed within **196/199 ms** (these measurements include a deliberate 160 ms observation pause). An initial ordinary locator tap was obstructed for its entire 5 s timeout; that timeout is evidence of interception, not an app latency measurement.

**Expected:** No idea reveals the exercise currently on screen; a transient message must not cover its touch target or perform a different learning action.

**Evidence:** [before, trial 2](phone-toast-2.png), [after, trial 2](phone-toast-2-after.png), [before, trial 3](phone-toast-3.png), [after, trial 3](phone-toast-3-after.png), [coordinates and outcomes](toast-trials.json), [phone journal overlay](phone-overlay.json). The round-8 editor report mentioned a similar *unconfirmed* obstruction; this run confirms the isolated rating → Undo → Redo path. No existing numbered row for this exact failure was found.

**Suspected code:** `apps/desktop/src/styles.css:3496` raises toasts only while `.review-bar` exists. After Redo advances to an unanswered exercise, that bar is absent and the toast drops onto the question’s bottom controls. `styles.css:3600` gives the toast’s Undo a 44 pt touch area; `apps/desktop/src/retro.css:217` positions the toast container at the bottom.

**Suggested fix:** reserve space above the phone’s answer controls for toasts in both review phases, including Hint/No idea/Check. Add a touch journey that redoes a rating and taps the next exercise’s No idea at its visible center.

### 2. A failed session ending dismisses review and offers no way to retry it

**S3 · Mac · 2/2, on separate days and fresh reloads.** Ratings and their daily minutes remain saved, but the learner loses the ending and cannot complete that session’s receipt through the screen.

1. From a fresh assigned Mac page, start review and record at least one rating.
2. Set `window.__ORE_FAIL = { session: "Session disk unavailable" }` after the session has started.
3. Click **Leave review**. Alternatively, rate the last exercise in a source-specific review so it ends automatically.
4. Clear the failure and look for a way to retry the ending.

**Actual:** Review disappears into Home (Day 3) or the source (Day 4), with a transient **Session disk unavailable** toast and no retry action. The two failed sessions have ratings but no end receipt. Starting another review creates a different session; it does not recover the missed ending. Day 3 returned the error in **67 ms**.

**Expected:** keep enough session context to retry the ending, and state that the ratings are saved. Leaving should still be possible if the learner wants to go.

**Evidence:** [Day 3](d3-end-failure.png), [Day 4 repeat](d4-end-failure-repeat.png), [saved rating/session data](audit.json), [command responses](calls-small.json).

**Suspected code:** `apps/desktop/src/review-session.ts:523–525`: `finish()` catches the failure, notifies, then unconditionally calls `close()`.

**Suggested fix:** retain a recoverable ending state with **Try again**, preserving the session ID; retry the receipt without rerating exercises. Keep a separate option to leave with the already-saved ratings.

## UX misses

- **Ending while storage is slow:** with `__ORE_SLOW.session = 3000`, Leave kept the next unanswered exercise dimmed for **3,969 / 3,652 ms**, with no “Finishing…” label. Repeated 2/2 on Days 5–6 ([first](d5-slow-ending.png), [repeat](d6-slow-ending-repeat.png)). Disabled controls acknowledge something, so this is not claimed as a completely silent press. A brief finishing label would explain the wait and distinguish it from an unresponsive exercise.
- **Long Explain checks:** Day 4 still said “This can take about 20 seconds” at **98 s** ([screen](d4-explain-wait-later.png)). Good remained enabled and successfully let me continue, but the screen did not explain that option. After a longer wait, say the check is taking longer and that the learner can compare the answer and rate it themselves. This run does not attribute Codex’s delay to an Ore scheduling bug.
- **Confidence after Check:** typing an answer and pressing Check only turns “How sure are you?” orange until a confidence is chosen. I encountered this again on Day 1. This is the already-reported round-10 listener UX miss, not a new finding; a temporary “Choose how sure you are to check” would make the next action explicit.

## Known rows seen come back

No confirmed recurrence of a numbered fixed finding. F1012 held: Esc during a 2.2 s delayed rating completed the save and ended the session, usable after 2.987 s. F1020 held for a completed Explain check: Undo restored the typed answer and marks. F618 held when session reopening failed after Undo. F1106’s unavailable Fact-check wording was observed, rather than a false “Not a match.” F14 and other explicitly excluded open issues were not promoted.

## Saved ratings, due dates and endings

- **Every rating write was replayed independently with ts-fsrs:** 35 Mac writes and 31 phone writes, including subsequently undone writes, with **zero state-before/state-after mismatches**. Compared due, stability, difficulty, elapsed/scheduled days, repetitions, lapses and state. After Undo records, 28 Mac and 24 phone ratings remain. [Mac raw check](raw-rating-check.json), [phone raw check](phone-raw-rating-check.json), [effective Mac audit](audit.json), [effective phone audit](phone-audit.json).
- **54 Mac Today responses** matched the ratings effective at that point, with the three-minute per-exercise cap. **19 returned due entries** for exercises already rated in this run matched their latest saved due date. These are sampled queue checks, not proof of every queue ordering rule. [Reconciliation](reconciliation.json).
- **Six comparable Mac/phone ratings** of the same exercise, on the same date and with the same rating, gave identical stability and scheduled intervals: **46, 27, 4, 10, 119 and 1 days**. Exact due timestamps differ with the time of the press. The two libraries were independent; this is scheduling parity, not a sync test.
- **10 Mac and 21 phone successful end responses/records** matched their rating count, memories kept and capped memory gain **at the time they were written**. [Receipt checks](receipt-check.json). The two injected Mac ending failures produced no end receipt. A Day 6 Mac receipt becomes historical after Undo/Redo from Home: it still says four reviews, while the redone rating is saved outside that closed session. Today correctly follows the current journal; this is disclosed rather than claiming every old receipt equals the final effective history.
- Day changes reset today’s count, preserved prior days and changed what was due. The phone’s Day 5 unfinished answer reopened on the same exercise with its text intact ([screen](phone-d5-resumed.png)); the Mac’s draft also returned intact ([screen](d5-resumed-draft.png)). No daily new-exercise limit boundary was reached: maximum first ratings were two on Mac and one on phone. There was no skipped calendar day in this seven-active-day scenario.
- End rings matched saved credit: Mac Day 3 showed **18 of 10** for 17:54.304 (past-goal display rounds to the nearest minute); phone Days 3 and 7 showed **12 of 10**, with white bonus centers ([Day 7](phone-d7-end.png)). Mac Day 7 showed **3 of 10**. The cart ending was forced by the supplied random hook. Native audio/haptics were not certified.
- Day 7’s successful real Explain grade marked both key points and suggested **Easy**. My **Good** was saved, with Codex/model/prompt provenance. Pending-grade Undo restored the answer ready to check again; it did not leave a permanent spinner. No plainly wrong AI feedback was established in the completed check.

## Where the minutes went

Review columns are **saved goal credit / effective rating count**, not wall-clock human study time. Clock advances simulated thinking; tooling pauses while Review stayed visible can also enter its capped timer. Reading and adding were deliberately zero. Waiting lists the sum of recorded action-completion measurements, not a complete wall-time ledger; it overlaps saved review credit and must not be added to it. Unmeasured inspection, orchestration and recovery time is not estimated.

| Day | Mac review / ratings | Phone review / ratings | Reading / adding | Recorded waiting | Lost or extra work |
|---|---:|---:|---|---|---|
| Dec 1 | 1:46.956 / 3 | 1:18.580 / 2 | 0 / 0 | Mac 3.474 s; phone 1.703 s | Phone: three unintended Undo taps (two controlled repeats); recovery time not continuously metered. |
| Dec 2 | 6:22.548 / 5 | 1:21.199 / 3 | 0 / 0 | Mac 16.591 s; phone 1.564 s | Mac: wording check timed out; corrected second try. Phone: same flow without AI. |
| Dec 3 | 17:54.304 / 7 | 12:01.984 / 6 | 0 / 0 | Mac 4.365 s; phone 1.082 s | Mac: ending lost after injected session failure. |
| Dec 4 | 4:43.385 / 4 | 1:07.225 / 3 | 0 / 0 | Mac 1.068 s; phone 0.865 s; grade observed ≥98 s (overlaps quick-quiz work) | Mac: ending lost again; Explain still checking at 98 s. Phone: 6.5 s pause to let obstructing toast clear. |
| Dec 5 | 2:24.281 / 3 | 1:01.313 / 3 | 0 / 0 | Mac 10.793 s; phone 0.896 s | Mac: 3.969 s ending wait; no finishing label. |
| Dec 6 | 2:51.080 / 4 | 1:01.041 / 3 | 0 / 0 | Mac 6.891 s; phone 0.903 s | Mac: 3.652 s ending wait; no finishing label. |
| Dec 7 | 3:39.288 / 2 | 12:00.000 / 4 | 0 / 0 | Mac 16.604 s; phone 0.971 s | No additional confirmed loss. |

## Felt slow

The longest observed wait was the Day 4 Explain check, still pending at **98 s**. The completed Day 7 Explain check took **15.054 s**, including a deliberately injected 2 s response delay. A Fact wording check reached its fallback at **12.473 s**. Delayed endings took **3.969 / 3.652 s**; ordinary recorded Mac ratings took roughly 0.15–0.33 s, and phone ratings roughly 0.07–0.10 s. Loading and checking messages were visible. Completion time alone is not evidence that a press received no immediate feedback.

[Every measured wait, slowest first](felt-slow.md) includes the full measurement list and exclusions. [Raw timings](timings.jsonl) preserve the initial 50 ms loading-container measurement that was excluded from “usable exercise” latency. The artificial delays are identified above. A second Day 7 grade was still pending during the Undo check; its completion was not timed.

## What passed

- Facts accepted exact answers; both hints worked; corrected second tries preserved the chosen rating.
- Fact edits survived reopening on both builds; Mac Delete/Undo/Redo/Undo restored the same exercise file (returned to a later review, as its toast says).
- Later and rating history worked on Mac; phone history worked except for the obstructing toast’s unintended touch action.
- A refused rating retained the checked exercise and could be retried without duplicate effective credit.
- A refused session start offered Try again and recovered.
- Failed Explain grading kept the answer and exposed manual key-point marks; selected ratings remained the learner’s.
- Quick quiz recorded its own rating/session while the main Explain answer stayed intact; the browser exercised `quiz-open` / `quiz-away`, not the native keyboard registration.
- Main review continued past the goal; short days and bonus days showed the correct saved minutes.
- Saved review states and all inspected due dates matched independent replay on both platforms.

## Boundaries and cleanup

Only `codex-out/reviewer/` was written by the tester; library changes went through the supplied app. The phone overlay artifact contains only this run’s review/session writes, not a library dump. No application source edits, commits, servers, watchers or browser launches. The assigned pages and final context/connection were closed; the shared WebKit service and supplied servers were left running. Initial driver/selector mistakes were corrected and excluded from findings and latency claims. Source lines refer to the inspected checkout; the exact commit of the externally supplied bundle was not independently established. This report cannot claim remix, cloze/occlusion-specific presentations, phone Explain/AI, native shortcut/window lifecycle, real device keyboard, or sync passed.
