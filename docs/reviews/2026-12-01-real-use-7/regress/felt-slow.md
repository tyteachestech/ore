# Felt slow

Measured intervals; overlapping UI and bridge durations are not additive. Injected waits are identified.

| Day | Action | Milliseconds | Note |
|---|---|---:|---|
| 4 | Finish key-point preparation — bridge | 26,307 |  |
| 1 | Review Ask why / another source — bridge completion | 20,147 |  |
| 4 | Finish first answer check — bridge | 16,943 |  |
| 2 | D2 Review asks about own note | 10,808 |  |
| 3 | D3 tutor highlight note | 10,325 |  |
| 1 | D1 tutor source note | 8,711 | Call completion; final reply paint was not timed |
| 2 | D2 slow first Feed | 4,316 | Includes injected 3,000 ms delay; loading feedback present |
| 2 | D2 Feed Try again 0 | 3,399 | Includes injected 3,000 ms delay; loading feedback present |
| 2 | D2 Feed Try again 1 | 3,385 | Includes injected 3,000 ms delay; loading feedback present |
| 1 | D1 charts add via palette | 2,303 |  |
| 1 | Phone D1 Home usable | 1,266 |  |
| 1 | D1 follow Julia from palette | 859 |  |
| 1 | D1 review opens | 840 |  |
| 4 | D4 chart Reimport | 816 |  |
| 1 | D1 slides.key refusal | 792 |  |
| 1 | D1 lessons.zip refusal | 288 |  |
| 1 | D1 Review why and another source | 248 | Submission only; NOT answer latency |
| 2 | D2 grouped equation check | 45 |  |

Two drawing-read waits were deliberately delayed by 1,500 ms each; end-to-end completion was not timed. The repeated grouping check reached Good, but its endpoint timing was invalid and was not retained. Selector timeouts and time between tool calls are excluded.
