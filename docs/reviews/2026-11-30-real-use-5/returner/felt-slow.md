# Felt slow — all measured waits

Real elapsed time from Node performance.now around the UI action; the one marked bridge measurement is the supplied shim’s performance.now clock. Check-to-state rows end when rating controls appear, which can precede AI feedback. Leave-to-settled rows include screenshot capture and a deliberate final 1,000 ms settling allowance; they are observation bounds, not a pure rendering benchmark. Failed harness selectors and their timeouts are excluded.

| Day | Action and endpoint | ms |
|---|---|---:|
| 15 | AI Check to feedback — deck difficulty | 10438 |
| 16 | AI Check to feedback — causal scenes | 10161 |
| 15 | AI Check to feedback — FSRS dates | 9618 |
| 14 | AI Check to feedback — revise tutorial | 8961 |
| 14 | AI grade: delayed comparison (bridge performance.now) | 8607 |
| 16 | AI Check to feedback — routine | 7929 |
| 15 | Leave to settled end tallies | 5248 |
| 16 | Leave to settled end tallies | 4653 |
| 1 | Leave review | 845 |
| 14 | Leave to end | 837 |
| 4 | Leave to end | 827 |
| 16 | Not yet to review | 825 |
| 1 | Not yet to first question | 822 |
| 14 | set daily new limit to five | 595 |
| 1 | open Home | 566 |
| 1 | open Home | 461 |
| 1 | open Home | 458 |
| 10 | morning reload | 454 |
| 9 | morning reload | 431 |
| 4 | picker Start opens review | 391 |
| 1 | open Home | 368 |
| 15 | morning reload | 342 |
| 5 | morning reload | 336 |
| 16 | morning reload | 331 |
| 12 | morning reload | 326 |
| 11 | morning reload | 323 |
| 14 | morning reload | 318 |
| 2 | morning reload | 312 |
| 7 | morning reload | 312 |
| 4 | morning reload | 311 |
| 13 | morning reload | 304 |
| 3 | morning reload | 298 |
| 8 | morning reload | 298 |
| 6 | morning reload | 295 |
| 15 | rate Good — In spaced repetition, what would a single difficulty estimate for an entire flashcard deck hide? | 289 |
| 15 | rate Good — Which word links the Story Spine's middle beats? | 286 |
| 1 | rate Good | 268 |
| 14 | rate Good — Your AI tutorial ends with a practice question while the answer is still on screen. How would you revise the question so learners have to work a little to recall the idea? | 260 |
| 4 | rate Good — Explain why rereading creates an illusion of competence. | 252 |
| 1 | rate Again to next | 249 |
| 14 | rate Good — In learning science, what is the testing effect? | 249 |
| 15 | picker Start opens review | 239 |
| 14 | rate Good — After an AI lesson, one group practices recalling the material while another spends the same time rereading. How would you check which group remembers more over time? | 236 |
| 14 | rate Good — Which two variables does FSRS track per card? | 235 |
| 16 | rate Good — In a video script, you test an AI support bot in one scene and add source citations in another. The scenes can trade places without changing the story. How would you rewrite them so their order matters? | 231 |
| 16 | rate Good — In a script, how can showing a character’s usual routine make the event that sets the story in motion matter? | 229 |
| 14 | rate Good — What is the hypercorrection effect? | 228 |
| 15 | rate Good — In FSRS, why might two flashcards you answer correctly today be due again on different days? | 227 |
| 14 | picker Start opens review | 222 |
| 14 | rate Good — What is retrieval practice? | 210 |
| 4 | rate Hard — Name the five workflow patterns. | 194 |
| 4 | rate Again — What is the hypercorrection effect? | 160 |
| 1 | resume rate Good | 155 |
| 14 | rate Good — Name the five workflow patterns. | 152 |
| 15 | rate Good — What does the Story Spine force a writer to show? | 141 |
| 4 | open quick | 125 |
| 4 | Home Start opens picker | 65 |
| 15 | Check — What does the Story Spine force a writer to show? (answer/checking state, not AI completion) | 59 |
| 14 | Check — Name the five workflow patterns. (answer/checking state, not AI completion) | 56 |
| 15 | Home Start opens picker | 56 |
| 14 | Home Start opens picker | 54 |
| 4 | Check to visible answer/checking state (not AI completion) | 52 |
| 14 | Check — What is the hypercorrection effect? (answer/checking state, not AI completion) | 47 |
| 14 | Check — After an AI lesson, one group practices recalling the material while another spends the same time rereading. How would you check which group remembers more over time? (answer/checking state, not AI completion) | 47 |
| 16 | Check — In a video script, you test an AI support bot in one scene and add source citations in another. The scenes can trade places without changing the story. How would you rewrite them so their order matters? (answer/checking state, not AI completion) | 47 |
| 14 | check new testing-effect Fact | 44 |
| 15 | Check — In FSRS, why might two flashcards you answer correctly today be due again on different days? (answer/checking state, not AI completion) | 43 |
| 16 | Check — In a script, how can showing a character’s usual routine make the event that sets the story in motion matter? (answer/checking state, not AI completion) | 43 |
| 14 | Check — Your AI tutorial ends with a practice question while the answer is still on screen. How would you revise the question so learners have to work a little to recall the idea? (answer/checking state, not AI completion) | 42 |
| 15 | Check — In spaced repetition, what would a single difficulty estimate for an entire flashcard deck hide? (answer/checking state, not AI completion) | 42 |
| 14 | Check — Which two variables does FSRS track per card? (answer/checking state, not AI completion) | 40 |
| 1 | No idea reveals | 39 |
| 15 | Check — Which word links the Story Spine's middle beats? (answer/checking state, not AI completion) | 39 |

Day 4’s full AI wait was not timed by the UI helper. Request-to-usage-completion timestamps give 7,424 ms; this is a separate reconstruction, not a performance.now measurement. See ai-duration-crosscheck.json.
