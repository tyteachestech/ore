# Tutor: five-day friction log

Live notes are retained below; the measured detail section expands shorthand entries. `log-live.md` preserves the original notes. UI timings use page `performance.now()`. AI measurements usually end when Stop/checking disappears; text can still animate. Bridge timings measure the CLI response, not final painting. Locator mistakes/timeouts are excluded.

- Day 1 · 6 Read / add · Gutenberg HTML import refused HTTP 503 (626 ms bridge); helpful copy/paste recovery shown. 60-second harness timeout is not learner waiting.
- Day 1 · 6 Read / add · Second Gutenberg URL refused in 1,351 ms; switching to a public-domain mirror.
- Day 1 · 6 Read / add · Raw GitHub mirror saved as 11-h with title/contents HTML as code and no chapter outline. Much of its prose remains readable; this is not wholesale text loss. Downloaded HTML is next recovery. Finding T2.
- Day 1 · 6 Read / tutor · d1-goal-example completed; see timing ledger.
- Day 1 · 3 Review · Wrong Explain answer received 1/2 with accurate correction in 9,942 ms; changed fluency mark to missed and chose Again. Five-minute goal met using 300,000 ms simulated thinking; quick quiz also rated.
- Day 2 · 6 Read / tutor · d2-summary completed; see timing ledger.
- Day 2 · 6 Read / tutor · d2-selected-question completed; see timing ledger.
- Day 2 · 6 Read / tutor · d2-cross-source completed; see timing ledger.
- Day 2 · 6 Read / reopen chat · Pasted and sent cross-source follow-up just after selecting yesterday chat; Send cleared field but the displayed chat never showed the question (62 ms stop-state). Checking save destination and repeating later; not yet a finding.
- Day 2 · 6 Read / tutor · d2-cross-source-settled completed; see timing ledger.
- Day 2 · 6 Read / reopen chat · Repeated misplaced follow-up with chat reads delayed 2 s: sent Chapter II/Mabel question while switching from The Pool of Tears to Alice’s changing sense of self; destination opened without the new question. Both occurrences saved to the old chat, not lost.
- Day 2 · 3 Review / 5 Close · Correct explainer answer earned 3/3 after 12,458 ms. Injected rating failure displayed in 218 ms and kept the answer; retry saved Good. Quick quiz ended at five-minute goal.
- Day 3 · 6 Read / tutor · d3-reading-line completed; see timing ledger.
- Day 3 · 6 Read / phone handoff · No Alice source or Pool of Tears chat in the independent phone seed; no Chats/Tutor entry in drawer or search. Cannot validate same-chat sync in this harness.
- Day 3 · Review · Phone explained that AI checking runs on the Mac, showed the model answer and let me mark both key points and rate Good; reveal took 61 ms.
- Day 4 · 6 Read / tutor · d4-current-section completed; see timing ledger.
- Day 4 · 3 Review · Difficulty and stability was not a match for the FSRS variables. Needed Show answer before self-rating; checking whether this is the known literal-match limitation.
- Day 4 · 6 Read / tutor · d4-selected-new-question completed; see timing ledger.
- Day 4 · 3 Review / 5 Close · Quick quiz reached the goal with two effective Good ratings. Undo restored the FSRS fact to due and removed its first time credit. Reordered correct words needed Show answer twice; D359/D372 intentionally use strict matching, so retained as friction rather than a new defect.
- Day 5 · 6 Read / tutor · d5-explicit-ending completed; see timing ledger.
- Day 5 · 6 Read / add recovery · Reimported the raw HTML mirror through Source actions: still named 11-h, no chapter outline (0 buttons), and the title/contents markup appears as a code block. Reproduced after initial import and Reimport. Other paragraphs remain readable; this is not wholesale text loss. Local HTML import had proper chapters.

## Measured detail, in day order

- Day 1 · 6 Read / recovery · Mirror import took 847 ms UI / 358 ms bridge. Adding the downloaded HTML took 826 ms UI / 252 ms bridge and produced the book title, author and twelve chapters. Download/search time was not separately measured.
- Day 1 · 6 Read / goal · Wrote the goal in the source note, then needed code/decision reading to learn the tutor receives the linked skill's goal instead. Set Storytelling & Writing's goal to a two-minute science-explainer opening. The source screen should have made the goal's actual location clearer; no second independent defect established.
- Day 1 · 6 Read / tutor · Next-section preview took 13,375 ms bridge; goal-relevant example took 17,028 ms UI. Waiting feedback stayed visible. Both were useful; saved the example's exercise and opened its citation.
- Day 1 · 5 Close · Main review credited 361,305 ms. One later quick Fact Good added 19,668 ms; the rating survived tomorrow, but I closed that quick page before its ending, so no Day 1 quick-end claim.
- Day 2 · 6 Read / interruption · Chapter II opened in 422 ms. Stopped its summary after 6,953 ms; Stop responded in 50 ms and offered Try again. Retry took 24,900 ms, longer than the roughly-ten-second estimate.
- Day 2 · 6 Read / selection · Selected question took 18,094 ms; answer addressed the words. Clearing Selected needed a hover to reveal X, then a different selection replaced it. No stale-selection defect.
- Day 2 · 6 Read / wrong chat · Natural misdirected follow-up ran for 23,538 ms bridge in the chat I was leaving. Retyping after the destination settled took 17,043 ms UI. The recorded 62 ms is a chat-switch/Stop-state endpoint, NOT an answer latency. T1 cost a repeated send and an unmeasured search for the missing turn.
- Day 2 · 6 Read / repeat · With chat reads delayed 2,000 ms, the Mabel question again saved in the old chat; its background reply took 21,223 ms bridge. This second occurrence was a deliberate confirmation, not an additional natural-day cost. T1 reproduced twice.
- Day 2 · 3 Review / 5 Close · Explain correction took 12,458 ms. Injected rating failure appeared in 218 ms and retry saved once. All four effective ratings credited 396,124 ms; main end showed two kept, +5 days and seven rounded minutes.
- Day 3 · 6 Read / tutor · Chapter III's spoiler-free reading prompt took 14,502 ms UI. Reopened chat retained history and citation opened.
- Day 3 · 3 Review / 5 Close · Correct rereading explanation graded 2/2 in 10,127 ms. My Good overrode suggested Easy. Quick end: two kept, +11 days, six rounded minutes; files credited 340,700 ms.
- Day 3 · 2 Open / phone · Initial usable Home took 1,097 ms. Separate seed had neither Alice nor the Mac chat. Same-chat handoff remains untestable here, not a sync-failure finding.
- Day 3 · 3 Review / phone · Manual Explain check took 61 ms; screen explained AI checking runs on Mac. Marked both points and Good. IndexedDB saved one rating, 15,031 ms and one kept-memory receipt.
- Day 4 · 6 Read / tutor · Chapter IV opened in 589 ms. “Explain this part simply” identified Chapter IV without naming it; 24,097 ms UI. F965 did not recur.
- Day 4 · 6 Read / selection · Selected “How queer it seems”; new-word question took 11,976 ms UI. Sent selection and answer used these words rather than Day 2's phrase.
- Day 4 · 3 Review / literal check · “Difficulty and stability” did not match “Stability and difficulty”: one extra Show answer press before Good. Repeated after Undo and reopening quick review, same outcome; second Check took 37 ms. D359/D372 explicitly choose strict matching, so this is accepted-design friction, not a new defect.
- Day 4 · 3 Review / Undo · Undo removed the first Fact rating's credit and restored it to due. Reopening quick review allowed the second attempt. The undone event remains in the append-only file but is excluded from effective totals.
- Day 4 · 3 Review / 5 Close · FSRS Explain earned 2/2; observed grading bound 14,545 ms (observer attached after Check). My Good saved. Two effective ratings credited 345,620 ms; end showed two kept, +5 days and six rounded minutes.
- Day 5 · 6 Read / reopen · Chapter V opened in 536 ms; saved chat retained earlier turns and the new Selected answer.
- Day 5 · 6 Read / requested ending · Explicitly asked for the ending despite not reading it: 25,123 ms UI. Accurate account of Alice waking and her sister imagining her grown up; requested spoiler was appropriate. All three citations opened.
- Day 5 · 3 Review · Deliberately swapped stability/difficulty: 0/2 in 8,391 ms, accurate correction, my Again saved. Correct science-explainer opening: 3/3 in 13,907 ms, my Good saved.
- Day 5 · 5 Close · Quick end showed one kept, one missed, +2 days and six rounded minutes. Two effective ratings credited 360,000 ms after the per-exercise cap.
- Day 5 · 6 Read / citations · Opened all 32 saved citation entries across both chats, including misplaced replies, in a bounded pass. Individual screenshots and timings: citations.jsonl. Those audit timings include a deliberate 200 ms settle. Several raw-copy excerpts expose HTML entities/tags, extending T2 into tutor use.
- Day 5 · 6 Read / import repeat · Reimport took 431 ms bridge. Title/contents still showed markup and there were zero chapter-outline buttons. T2 confirmed after initial import and reimport; local HTML copy remains usable.
- Day 5 · 5 Close / audit · Fourteen effective Mac ratings plus one undone rating match the chosen values. Nineteen observed Today totals and six completed-session review/kept/depth totals match files. One initial seed due comparison is not explained by its latest timestamp's stored state; no new due-date bug claimed without replay confirmation.
