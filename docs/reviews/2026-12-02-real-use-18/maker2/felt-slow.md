# Felt slow

These are action-to-observed-result intervals measured with performance.now(). They are not all first-feedback measurements. Artificial clock advances are excluded.

| Day | Milliseconds | Action | Meaning |
|---|---:|---|---|
| 3 | 15,544 | Forge Explain grading | Real AI response received |
| 5 | 14,834 | Highlight Try it grading | Real AI response received |
| 2 | 10,956 | Dig questions | Completed action or observed control; includes Playwright overhead |
| 2 | 9,434 | Ask rewrite ready | Completed action or observed control; includes Playwright overhead |
| 2 | 4,047 | Rate Good | EXCLUDE as app latency: confirmation guard required a deliberate second press |
| 1 | 821 | Review usable | Completed action or observed control; includes Playwright overhead |
| 5 | 522 | Repeat edited table cell | Completed action or observed control; includes Playwright overhead |
| 3 | 453 | Rating saved Good | Completed action or observed control; includes Playwright overhead |
| 1 | 338 | Create table exercise | Completed action or observed control; includes Playwright overhead |
| 5 | 337 | Rating saved Good | Completed action or observed control; includes Playwright overhead |
| 2 | 316 | Rate Good | Completed action or observed control; includes Playwright overhead |
| 1 | 314 | Save first reflection | Completed action or observed control; includes Playwright overhead |
| 2 | 314 | Rate Hard | Completed action or observed control; includes Playwright overhead |
| 1 | 303 | Import workshop guide | Source heading visible; reader body was still opening |
| 2 | 303 | Apply mole rewrite | Completed action or observed control; includes Playwright overhead |
| 5 | 299 | Rating saved Good | Completed action or observed control; includes Playwright overhead |
| 4 | 271 | Rating saved Good | Completed action or observed control; includes Playwright overhead |
| 5 | 234 | Rating saved Good | Completed action or observed control; includes Playwright overhead |
| 2 | 214 | Rate Good | Completed action or observed control; includes Playwright overhead |
| 1 | 213 | Save table question edit | Completed action or observed control; includes Playwright overhead |
| 3 | 134 | Rating saved Good | Completed action or observed control; includes Playwright overhead |
| 3 | 129 | Rating saved Good | Completed action or observed control; includes Playwright overhead |
| 5 | 124 | Rating saved Good | Completed action or observed control; includes Playwright overhead |
| 2 | 42 | Explain check | EXCLUDE as completed AI latency: rating buttons appeared while grading continued |
| 2 | 40 | Check table answer | Completed action or observed control; includes Playwright overhead |
| 1 | 38 | Start review picker | Completed action or observed control; includes Playwright overhead |
| 1 | 34 | Add Forge try | Completed action or observed control; includes Playwright overhead |
| 4 | 34 | Save highlighted try reflection | Click returned; not the background AI completion |

Dig Day 1: the result was observed within 15,947 ms, but the observer was not attached for exact completion. It had one eligible idea and did not run the normal AI check. Day-2 Dig feedback was already available when its observer attached (23 ms); no trustworthy completed-feedback latency was retained. These are not added to the waiting totals.
