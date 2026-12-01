# Striver friction log

Seven forward-only days, December 1–7, 2026. Waits measured around UI actions with performance.now(); deliberate clock advances identified separately.


- Day 1 | 3 Review | Again saved in 229 ms; answer reveal 40 ms. No blank wait observed. Seed agent-memory answer is generic; excluded as seed content.
- Day 2 | 3 Review | Real answer check took at most 9070 ms; Reading your answer shown.
- Day 2 | 5 Close / Apply | First reflection saved from check-in in 1359 ms. Real coaching appeared. Left second reflection and Dig unfinished.
- Day 3 | 3 Review / 5 Close | Two deliberate 180000 ms forward clock jumps tested 5-minute goal and bonus lap; no timer freezing. These are simulated review credits, not real thinking time.
- Day 3 | 2 Open, iPhone | Home took 1150 ms to become usable. Initial-frame feedback was not sampled, so this is a measured wait, not a confirmed blank-wait defect.
- Day 3 | Apply | An injected reflection-save failure retained the text; clearing it and pressing Again saved. Ordinary reload retained the reflection. A separate context-storage transfer initially omitted an unflushed draft; excluded as a harness artifact.
- Day 4 | Apply / interrupted Dig | After 15421 ms waiting for real questions, submitted first follow-up with Answer, typed second, and pressed Esc. Reopening starts an empty Dig; both follow-up texts are absent. First occurrence; will repeat after reload.
- Day 4 | Apply / exercise | Clicked the generated exercise under the try expecting to answer it; nothing opened. Had to inspect Forge.tsx to learn it is a non-interactive paragraph with a hover hint.
- Day 4 | 3 Review | Fact check waited 9377 ms with feedback shown. I could choose Good despite the AI’s suggestion; generic seed rubric is excluded from content-quality findings.
- Day 4 | Apply | The third completed use became Yours in 824 ms. Its coaching request ran for 7401 ms in the background; the page stayed usable.
- Day 5 | 1 Cue / 2 Open | Missed study day: checked morning ring reset to zero, then left without review or reading. No rating expected.
- Day 6 | Apply / interrupted Dig | Reproduced after fresh day-6 reload: first follow-up submitted, second drafted, Esc. Both answers lost; fresh empty Dig opens. Second real AI question wait 18455 ms. 2/2.
- Day 6 | 3 Review | Finding the exercise shown under the try took two command-palette searches: find/open the try source, then run Review this source. Directly clicking its question had not opened it on Day 4.
- Day 6 | 3 Review | Explain revealed the reference answer in 42 ms, then showed Checking your answer. The real grade request took 14284 ms and marked 3/3 key points. The human Good choice persisted.
- Day 6 | Apply, iPhone | The reflection draft survived three days and reload. Dig closed with Saved in your note in 86 ms; no AI result was claimed. Its note body was not exported before context closure.
- Day 7 | 3 Review / quick quiz | Native shortcut configured and retained as Ctrl+Alt+Shift+Q. The browser mock does not implement native registration/window opening; exercised quiz-open event instead, not a confirmed system-wide shortcut.
- Day 7 | 3 Review / quick quiz | Quick quiz rated independently and while main Review was open. Main returned to its revealed answer; both sessions saved separately. Effects off made 0 audio starts; on produced starts in main and already-open quick window.
- Day 7 | 2 Open / 5 Close | Final Home showed <1 of 5 min; files total 46246 ms across two quick sessions and one main review. AI 24/15 and Learning 23/14 match independently calculated solid/ready-today counts.
- Harness | Cleanup | The interactive runner closed its owned pages/context and exited. The first noninteractive setup helper could not receive input and remained connected; the sandbox rejected its termination. No further tests or loops were sent to it.
