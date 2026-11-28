# Quick — friction log

Live notes from the five-day sequence; final file checks clarify two observations below. Dates: Day 1 Nov 28, Day 2 Nov 29, Day 3 Nov 30, Day 4 Dec 1, Day 5 Dec 2. Steps follow daily-session.md. Measurement limits are in report.md; all numeric action/service probes are in felt-slow.md.

- Day 1 · 3 Review: First real Explain check exposed the answer and ratings immediately (43 ms) while grading continued with visible Checking your answer feedback; the 43 ms is not grading completion.
- Day 1 · 3 Review: Harness correction: creating main with its own initial clock reset the shared context clock on Day 1. Day 1 timestamps cannot validate chronological scheduling; Days 2–5 will move only the shared context clock forward. Excluded from product findings.
- Day 2 · 3 Review: waited 8.187 s for the real Explain grade; answer and rating controls remained available with Checking your answer feedback.
- Day 3 · 3 Review: waited 9.843 s for the real Explain grade; answer and rating controls remained available with Checking your answer feedback.
- Day 3 · 3 Review: injected a failed save; error appeared in 214 ms, rating log stayed at 28 lines, and retry was required.
- Day 4 · 5 Close: After another quick burst said All caught up, Undo in main restored the sponsor exercise and Home fell back to 2 of 10 min. Checking tomorrow whether the completed-day mark agrees.
- Day 5 · 2 Open: Yesterday changed from short (2:14.341, one exercise due after Undo) to met without any new rating. Same stale caught-up receipt behavior observed after Day 2; 2/2 calendar transitions.
- Day 5 · 3 Review: AI grading took 9.651 s with Checking your answer visible. An injected failed rating left the exercise and history intact; retry succeeded.

## Clarifications from the saved sequence

- Day 1 · 3 Review: a deliberately overridden No idea answer required a second Good press; rapid automated repeats within 500 ms were ignored. The on-screen confirmation explained the extra press. Reading the guard code resolved a test-driver timing mistake, not a missing learner instruction.
- Day 2 · 3 Review: I expected to resume my JSON answer immediately after a break, but the reopened burst showed the AGI retry first with an empty answer. One intervening exercise came before JSON. The JSON draft's active time was retained; I did not capture its restored text before the helper revealed its answer, so only Day 1 has a verbatim draft-resume check. This order follows the same-day retry rule and is not reported as data loss.
- Day 2 → Day 3 · 5 Close / 2 Open: quick's caught-up receipt survived main's Undo. Effective credit was 401,381 ms after Undo, below ten minutes; next morning the historical completed-day total increased from 2 to 3. This was the first occurrence of the same cause repeated on Days 4–5.
- Day 4 · 5 Close: available exercises ran out after two rated quick bursts (three, then one), so I could not do three full bursts without inventing work. The final quick receipt said one memory kept and its file agreed.
- Day 5 · 5 Close: after three rated bursts, Esc left 303,673 ms of credit (5 of 10 min) and six exercises due. It closed without an end screen, as the quick-quiz rule specifies.
