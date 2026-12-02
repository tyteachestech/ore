# Felt slow

Measured with Node performance.now() around UI actions. Conditions are DOM visibility/enabled state; phone animation may still be settling. Dispatch measurements are not full network completion. No instrumented first-paint claim is made.

| Day | Action | ms |
|---|---|---:|
| 1 | Day 1 Fact check first feedback | 12420 |
| 1 | iPhone launch to usable Home | 1234 |
| 5 | iPhone Back restores skill note | 814 |
| 2 | iPhone reload skill note | 526 |
| 3 | iPhone reload source note | 521 |
| 1 | Mac launch to Home | 512 |
| 4 | Leave and return to long source note | 404 |
| 1 | Reopen source from Home | 326 |
| 5 | Mac relaunch from writing 1 | 325 |
| 2 | Save retrieval diagram | 323 |
| 5 | Mac relaunch from writing 2 | 316 |
| 5 | Reopen note after overlapping edits | 242 |
| 2 | iPhone follow skill-note link | 140 |
| 4 | iPhone backlink opens source note | 108 |
| 1 | iPhone open Learning | 102 |
| 5 | Leave note while save response delayed 1800 ms | 94 |
| 5 | Day 5 start review picker | 66 |
| 3 | Palette Add dispatch | 54 |
| 4 | Day 4 Fact check | 46 |
| 3 | Palette Follow dispatch | 30 |

The 323 ms first diagram save belongs to the forced-random harness attempt and is excluded from product-performance conclusions. The 1,800 ms note delay was injected; its 94 ms exit measurement is the navigation response, not time to finish saving. Follow/Add timings end when the command palette closes; subscription/import completion was verified later, not continuously timed.
