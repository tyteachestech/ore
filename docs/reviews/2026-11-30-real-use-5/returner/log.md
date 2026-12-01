# Returner friction log

The journey used December 1 as Day 1, December 4 as Day 4, December 14 as Day 14, and December 15–16 as the two following days. All intervening mornings advanced one day at a time to 08:00 Pacific and reloaded without a review. Thinking time was advanced with setSystemTime; timers kept running. No phone journey. This log separates learner friction from normal waits and from test-harness mistakes.

## Moments during the journey

- Day 1 · Open/Review · I wanted to start learning. Start review opened What to review, then another Start and Not yet dismissed the active-try check-in. The check-in-to-exercise wait was 822 ms. These are visible choices, not lost presses.
- Day 1 · Review · I typed the agent/workflow answer and pressed Check without choosing confidence. It stayed on the answer and highlighted How sure are you. Choosing Sure completed the check. One extra press; explicit feedback, so not a defect.
- Day 1 · Close · Leave took 845 ms to produce the end-screen controls. The first end counted 4:17.393 of review, one memory kept and +22 days; the ring showed 4, correctly flooring time below the goal.
- Day 1 · Read · I read to the middle of The Testing Effect and scrolled to about 430 px. I left without Finish. The attempted click on the collapsed outline was a harness mistake, not a learner-facing inaccessible-control finding; the reader’s normal scroll worked.
- Day 1 · Review/interruption · I left a typed answer without rating, closed the page and reopened the same day. Home took 458 ms to become usable; review required the start controls again, and the exact draft remained. Changing and rating it added one saved review, not two.
- Day 1 · Review/interruption · I left the next Explain answer unfinished and closed the page before the gap. Saved ratings stayed at three; the unfinished answer did not count.
- Days 2–3 · Open · No learning actions. The ring reset to zero; no missed-day count or reprimand appeared. Reloads took 312 and 298 ms.
- Day 4 · Open · After the three-day gap, Home showed 0 of 10 min and Two minutes is plenty today. Reading resumed at scrollTop 429, beside the same passage. Start-picker and picker-to-review waits were 65 and 391 ms.
- Day 4 · Review · The older Explain draft was set aside with Restore. One Restore press recovered the complete sentence; it was not lost. The real AI displayed Checking your answer. Its full wait was not captured by the UI timer; the request/usage timestamps give 7,424 ms. I could choose my own Good rating after the check.
- Day 4 · Close · The short session credited 5:11.377 from two ratings. End controls appeared in 827 ms; one quick-quiz rating later added 41.644 s to the day.
- Day 4 · Quick quiz/interruption · The previously missed hypercorrection question came first. I rated Again, then left the new FSRS answer typed but unrated and closed the quick page. Its window was opened through the supplied quiz-open event, not the native shortcut. A first event sent before the page listener mounted was a harness mistake and was excluded from waits.
- Days 5–13 · Open · Each day reloaded without learning. Home’s due total rose as dates arrived and enrichment supplied new exercises. Day 5 also retained the quick session’s owed retry before its next scheduled due time. No streak or missed-day counter appeared.
- Day 14 · Open/Read · After ten more days, Continue reading returned at scrollTop 428. Home offered the same forgiving two-minute option. The reading place had moved only 1 px since the earlier return.
- Day 14 · Review · The missed exercise returned second and saved Good once. Only two scheduled reviews were due; new exercises then filled the session. The first new item was third, not fifth, because there were no more scheduled reviews to interleave.
- Day 14 · Review · The two real Explain checks waited 8,607 ms (bridge measurement) and 8,961 ms (UI observation). Checking your answer remained visible. The second answer got 2/3 points; I could still select Good. No plainly incorrect or misleading grading claim is made.
- Day 14 · Review · The quick-window FSRS draft was available via Restore after ten days. It was rated once. Seven ratings credited exactly 21 minutes; review continued after Goal met. The rest is extra.
- Day 14 · Close · Leave produced end controls in 837 ms. The screenshot taken four seconds later still showed the ring counting through 16 on its way to 21; this is not reported as a wrong total. The saved end receipt was seven kept, +35 days. A later long-session check waits for all tallies to finish.
- Day 14 · Open/settings · I set New exercises a day to 5 after meeting five new exercises. The save and refresh took 595 ms. Home said Goal met. 7 new exercises wait. Up to 5 start each day. Start review disappeared because nothing else was due. A harness waiting for that absent button timed out; that timeout was not app latency.
- Day 15 · Open/Review · The next morning’s new count was zero and five new exercises were available. The unfinished FSRS sentence appeared intact in the first question. Check-to-feedback waits were 9,618 and 10,438 ms. Both checks visibly worked while waiting.
- Day 15 · Close · The exercise was still on screen in the sample taken 100 ms after Leave; the close control had gone and the end arrived normally. The complete end observation took 5,248 ms, including screenshots and a final 1,000 ms allowance. The settled ring showed 12 for 11:30.305, with a bonus arc, four kept and +9 days. Above the goal the app rounds rather than floors minutes.
- Day 16 · Open/Review · The day reset to zero again. Start went to the active-try check-in; Not yet led to the exercise in 825 ms. Two Explain checks took 7,929 and 10,161 ms. Both showed checking feedback and preserved my chosen Good ratings.
- Day 16 · Close · Again the exercise was still on screen in the 100 ms Leave sample, then the end arrived normally. Settled-end observation: 4,653 ms including screenshots and the final 1,000 ms allowance. The ring showed 5 for 5:43.310, two kept and +5 days.
- Day 16 · Open · Final Home showed 5 of 10 min. Start review’s hover said 2 due, about 2 min in all. This was one unseen exercise plus hypercorrection, which became due at 08:07:00.477 during the session; it was not a duplicated rating.

## Measured action waits, in journey order

These lines retain every measured action over 100 ms, even when the app supplied prompt feedback. A next-screen wait does not by itself prove that the initial press had no response. Full measurements, including faster presses, are in felt-slow.md. Read-time, navigation deliberation and retyping were not separately timed; no minutes are invented for them.

- Day 1 · Open · open Home: 566 ms.
- Day 1 · Open · open Home: 461 ms.
- Day 1 · Open · Not yet to first question: 822 ms.
- Day 1 · Review · rate Again to next: 249 ms.
- Day 1 · Review · rate Good: 268 ms.
- Day 1 · Close · Leave review: 845 ms.
- Day 1 · Open · open Home: 458 ms.
- Day 1 · Review · resume rate Good: 155 ms.
- Day 1 · Open · open Home: 368 ms.
- Day 2 · Open · morning reload: 312 ms.
- Day 3 · Open · morning reload: 298 ms.
- Day 4 · Open · morning reload: 311 ms.
- Day 4 · Open · picker Start opens review: 391 ms.
- Day 4 · Review · rate Hard — Name the five workflow patterns.: 194 ms.
- Day 4 · Review · rate Good — Explain why rereading creates an illusion of competence.: 252 ms.
- Day 4 · Close · Leave to end: 827 ms.
- Day 4 · Review · open quick: 125 ms.
- Day 4 · Review · rate Again — What is the hypercorrection effect?: 160 ms.
- Day 5 · Open · morning reload: 336 ms.
- Day 6 · Open · morning reload: 295 ms.
- Day 7 · Open · morning reload: 312 ms.
- Day 8 · Open · morning reload: 298 ms.
- Day 9 · Open · morning reload: 431 ms.
- Day 10 · Open · morning reload: 454 ms.
- Day 11 · Open · morning reload: 323 ms.
- Day 12 · Open · morning reload: 326 ms.
- Day 13 · Open · morning reload: 304 ms.
- Day 14 · Open · morning reload: 318 ms.
- Day 14 · Open · picker Start opens review: 222 ms.
- Day 14 · Review · rate Good — Name the five workflow patterns.: 152 ms.
- Day 14 · Review · rate Good — What is the hypercorrection effect?: 228 ms.
- Day 14 · Review · rate Good — In learning science, what is the testing effect?: 249 ms.
- Day 14 · Review · rate Good — After an AI lesson, one group practices recalling the material while another spends the same time rereading. How would you check which group remembers more over time?: 236 ms.
- Day 14 · Review · AI Check to feedback — revise tutorial: 8961 ms.
- Day 14 · Review · rate Good — Your AI tutorial ends with a practice question while the answer is still on screen. How would you revise the question so learners have to work a little to recall the idea?: 260 ms.
- Day 14 · Review · rate Good — What is retrieval practice?: 210 ms.
- Day 14 · Review · rate Good — Which two variables does FSRS track per card?: 235 ms.
- Day 14 · Close · Leave to end: 837 ms.
- Day 14 · Review · set daily new limit to five: 595 ms.
- Day 15 · Open · morning reload: 342 ms.
- Day 15 · Open · picker Start opens review: 239 ms.
- Day 15 · Review · AI Check to feedback — FSRS dates: 9618 ms.
- Day 15 · Review · rate Good — In FSRS, why might two flashcards you answer correctly today be due again on different days?: 227 ms.
- Day 15 · Review · AI Check to feedback — deck difficulty: 10438 ms.
- Day 15 · Review · rate Good — In spaced repetition, what would a single difficulty estimate for an entire flashcard deck hide?: 289 ms.
- Day 15 · Review · rate Good — What does the Story Spine force a writer to show?: 141 ms.
- Day 15 · Review · rate Good — Which word links the Story Spine's middle beats?: 286 ms.
- Day 15 · Close · Leave to settled end tallies: 5248 ms.
- Day 16 · Open · morning reload: 331 ms.
- Day 16 · Open · Not yet to review: 825 ms.
- Day 16 · Review · AI Check to feedback — routine: 7929 ms.
- Day 16 · Review · rate Good — In a script, how can showing a character’s usual routine make the event that sets the story in motion matter?: 229 ms.
- Day 16 · Review · AI Check to feedback — causal scenes: 10161 ms.
- Day 16 · Review · rate Good — In a video script, you test an AI support bot in one scene and add source citations in another. The scenes can trade places without changing the story. How would you rewrite them so their order matters?: 231 ms.
- Day 16 · Close · Leave to settled end tallies: 4653 ms.
