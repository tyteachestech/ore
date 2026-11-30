# Pocket — five iPhone days

Used the supplied phone build in remote WebKit, November 30–December 4, at 390×844, touch, mobile mode, dark, 2× screenshots. Kept one context and one page at a time, closing each day's page and retaining its IndexedDB for the next day. Covered 12 ratings, Later, six nonempty session endings, a mid-answer reload, a seven-minute reading source, outline/back chip, folded notes, larger text, highlight and note, source/skill notes, search, two URL attempts, batch filing/archive/Undo, pinning, swipe actions, Settings and Finish/recall. **One repeated S3 design-friction finding; no confirmed new implementation regression or data loss.** Skipped native simulator/keyboard/notch validation, native selection handles, sync, real phone networking, AI generation, massive-book performance, injected phone save failures and exhaustive Mac parity. Prior phone results and the recent findings informed the scope. Only this output folder was written directly; no fixes or commits. [Friction log](log.md).

## Findings

### 1. A phrase copied from the learned pattern needs an extra answer reveal

**S3 · iPhone · intentional design tradeoff, not a regression.** Twice, typing “Because of that” made the learner stop and check whether they had misunderstood the Story Spine. Its source actually uses that phrase. The exercise's short answer is “Because.” The extra words trigger “Not a match. One more try.”

1. Open a fresh phone page with this seed/journey's retained library and start review. Pick Storytelling & Writing if filtering the queue.
2. Reach “Which word links the Story Spine's middle beats?” Seed exercise: `01M8Q7PWM0BXSMFMJQ6N7Y38NY`.
3. Type `Because of that`, select Sure, and tap Check.
4. Read “Not a match. One more try.” Tap Show answer.
5. The answer reads `Because.`; the original source's pattern reads “Because of that, ___.”

**Expected from the learner's task:** this source-faithful answer can proceed to comparison/rating without a remedial step. **Actual:** an extra Show answer tap is needed. It does not force a rating: I deliberately selected Again on Day 3 and Good on Day 5, and those exact choices were saved. This is **not** an automatically incorrect FSRS rating.

**Reproduced 2/2**, on Days 3 and 5 with a fresh page between them. Day 5 Check → retry message: **37 ms**; Show answer tap: **56 ms**. Cost: two extra taps across the week, plus unmeasured reconsideration. Screenshots: [retry](d5-correct-phrase-rejected.png), [revealed answer](d5-correct-phrase-revealed.png). Day 3's answer and chosen rating are preserved in `d3-final.json` and `audit.json`.

**Rule involved:** D359 deliberately uses strict matching, and D372 explicitly anticipates correct alternative wording failing. This is evidence about that choice's learning cost, not a request to silently relax it or use AI. Suspected implementation: `apps/desktop/src/fact-check.ts:6` and `:17`; retry message at `apps/desktop/src/Review.tsx:1092`. Any change to that rule needs Tyler's decision.

## Known rows seen come back

None confirmed. Search pasted as a whole phrase and Return opened the matching source, so F1008 did not recur. The reader Note target's approximately 41.5 pt sampled horizontal span matches round 2's already-inconclusive observation; its normal tap opened the note. Not reported again. Named open exclusions were not promoted to new findings.

## Limits that cost time

- **Mac shut, URL import unavailable here:** the same Gutenberg URL queued for the Mac on Days 1 and 5, with an explicit connection/next-step message in **874 / 854 ms**. The supplied `invoke` stub rejects native networking. This proves the fallback, not a native iPhone import failure. [First refusal](d1-url.png), [repeat](d5-url-refusal.png). I imported `reading.md` through the app's file input to continue; it is a copy of the repository's daily-session document with a local title and a small footnote added.
- **Phone without AI:** Explain displayed “Checking answers runs on your Mac for now. Mark what you got.” Both key points could be marked and Good saved. Finish saved recall and Done status; the new source has no exercises. This known D227 boundary means the run does not prove a self-replenishing phone-only habit. [Manual marking](d3-explain-manual.png), [saved recall](d5-recall-result.png).
- **Keyboard stand-in, twice:** shrinking 844 → 500 made Review's available area too short; restoring 844 recovered it. `PhoneApp.tsx:775` retains the full height and subtracts the difference as `--keyboard`, while this browser resize already shrinks the layout viewport. [Day 1](d1-fact-keyboard.png), [Day 5](d5-fact-keyboard-repeat.png). This proxy cannot certify a native keyboard obstruction. Source note, skill note and Settings were also exercised at 500 px and saved.
- **Forced rotation:** tested mid-review and mid-read. Native configuration explicitly locks portrait (`apps/phone/src-tauri/Info.ios.plist:3`). Forced browser landscape interacts with the same keyboard assumption. [Review](d1-review-landscape.png), [reading](d3-reading-landscape.png). No native rotation bug claimed.
- **Fields and touch measurements:** this desktop WebKit resolves `-apple-system-body` to 13 px. `dynamic-type.ts:54` therefore sets `--type: 0.765`; nominal 16 px fields compute to **12.24 px**, including Fact, Add and Settings. The viewport remained scale **1**; no actual focus zoom was observed. This is recorded, not represented as an iOS-device zoom regression. `controls.jsonl` contains settled hit-area samples for ratings, ending, Sources, Settings, reader and note. Early samples taken during navigation and transient toast samples are not findings. There is no claim that every control in the product passed 44 pt.
- **Gestures:** ordinary actions used touch taps. Highlight creation used a 650 ms mouse hold and drag in the touch-enabled page; source menu used synthetic touch-pointer events; archive/To read swipes used dispatched touch events. The writes succeeded, but native selection handles, haptics and real finger movement remain unverified.
- **Tester errors:** early selectors sometimes targeted a hidden underlying screen or a radio as a button. One broad textbox selector overwrote the source note on Day 2; I restored and extended it on Day 4. This was a tester write, not application data loss. Invalid readiness waits and selector timeouts are not app performance measurements.

## Saved days and end screens

The server seed files are unchanged by phone writes. Audits merge the read-only seed with each day's IndexedDB changes. [Audit script](audit.cjs), [audit result](audit.json), `d1-final.json` through `d5-final.json`, and corresponding `d*-merged-files.json` preserve the evidence.

| Day | Ratings | Credited review | Saved kept / memory days | Day's minute value |
|---|---:|---:|---:|---:|
| Nov 30 | 1 Good | 139,969 ms · 2:19.969 | 1 / 18 | 2 |
| Dec 1 | 2 Good | 246,127 ms · 4:06.127 | 2 / 28 | 4 |
| Dec 2 | 2 Again, 2 Good | 430,154 ms · 7:10.154 | 1 / 2 | 7 |
| Dec 3 | 2 Good | 213,580 ms · 3:33.580 | 2 / 14 | 3 |
| Dec 4 | 3 Good, in two sessions | 540,000 ms · 9:00 | 1 / 2, then 2 / 12 | 9 |

**26:09.830 total credited**, mostly deliberately advanced thinking time, not human wall-clock learning. Credit caps each rating at 180,000 ms (`packages/core/src/study.ts:145`). Day 5's three ratings each hit that cap. Reading, note writing and source recall added no review credit. Three exercises were first rated during this run: two on Day 3 and one on Day 4; the daily new limit was not exhausted.

All recorded ratings, answers, timestamps, prior states and next due dates are in `audit.json`. One early review was the intended same-session retry: Day 3's Explain miss returned before its next calendar due date. Other already-reviewed exercises were due when rated; first reviews had empty prior schedules.

Due times explain the apparent empty mornings: the Story Spine miss was due **Dec 3, 08:04:51**, after the Day 4 session ended at **08:03:43**. It correctly appeared on Day 5. On Dec 4 the FSRS Fact and Explain were due at **08:04:16** and **08:07:44**. Neither belonged in the first 08:00 session; both appeared after moving forward to 08:15 and reloading. No missed-day penalty or new-limit saturation was tested.

Home's observed values included 2, 7, 3 and finally **9 of 5 minutes**. The goal changed from 10 to 5 on Day 4 and persisted. Session receipt fields match the corresponding saved rating counts. **End screenshots are not all settled counts:** `d3-end.png` and `d5-bonus-end.png` caught the number animating upward (1 and 7); they must not be read as final totals or counter bugs. `Lap.tsx:40` counts upward over several beats. The final Day 5 Home showed 9 of 5; I did not capture every ending after its final animation beat. Exact end-ring visual verification therefore remains incomplete.

Final files retain the imported source, Learning filing, pin, Done state, recall, edited source note, skill note, and the highlight's quote/note. Batch archive and both swipe operations were undone; no final archive marker remains. The original seeded exercises remain. The new source has no generated exercises.

## Where the minutes went

These are compressed simulated days. Reading/organizing and recovery durations were not continuously metered; “unmeasured” does not mean zero.

| Day | Review credit | Reading | Adding / organizing | Waiting | Lost / recovery |
|---|---|---|---|---|---|
| 1 | 2:20 | Opening portion, outline, folded note, source note | URL attempt; local reading file | URL 874 ms; first journey Home 710 ms | Keyboard proxy investigation; selector corrections, unmeasured |
| 2 | 4:06 | Skill note; restored source note | Batch file, archive and Undo | Home 676 ms; individual transitions in log | Tester note overwrite, later corrected |
| 3 | 7:10 | Passage search, larger text, highlight/note | Long-press pin | Passage search 191 ms | One extra answer reveal; native gesture limits |
| 4 | 3:34 | Reopen and revise source note | Five-minute goal; coffee cue | Sources ready 630 ms; reader tap 516 ms | No confirmed learner data loss |
| 5 | 9:00 | Reopen, finish, recall, final note verification | URL retry; swipes and Undo | Interrupted reload 1,015 ms; URL 854 ms | One extra answer reveal; keyboard proxy repeat |

## Felt slow

[Every recorded interval, slowest first](felt-slow.md); raw data: `timings.jsonl`. These use host `performance.now()` around the action. Tap-only times measure input completion, not first visual feedback. Nested intervals overlap and must not be summed.

The longest valid foreground readiness measurements were the **1,015 ms interrupted review reload**, **874 / 854 ms URL fallback**, **710 / 694 / 676 / 630 ms page starts**, and **504 ms later reload**. A separate abandoned connection probe took 1,237 ms. Source/skill typing intervals of 2,060 / 1,743 ms include deliberate 35 / 25 ms per-character delays, so they are not typing-latency findings. Swipe intervals include a fixed 350 ms observation. No twice-reproduced silent wait over one second, or first-response failure beyond 100 ms, was established.

## What passed

- Twelve selected ratings persisted at the correct simulated dates.
- Later deferred the agent/workflow question; it returned on a later day.
- A missed Explain returned during the same session and accepted manual marking.
- A typed Fact answer survived reload and could be rated afterward.
- Due exercises returned after their exact due times; daily totals excluded reading.
- Pasted search terms selected a result and Return opened it.
- Outline/back chip and Notes fold/unfold worked.
- Larger reading text, highlight/note, source note and skill note persisted across days.
- Two-source filing and archive/Undo preserved the sources.
- Pinning and synthetic archive/To read swipes saved; Undo restored the previous state.
- Goal and daily cue persisted; Finish appended recall and marked the source Done.
- The owned page/context were closed; shared browser and servers stayed running.
