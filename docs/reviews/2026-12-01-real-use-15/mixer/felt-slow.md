# Felt slow

Intervals from performance.now(), including automation overhead. Initial shell readiness is not whole-library readiness. Reply controls may return before the last text-animation frame.

| Milliseconds | Action / observation |
|---:|---|
| 22,963 | Day 4 — Read/Dig restart check 1: questions ready — 22963 ms; mole visible. |
| 22,932 | Day 2 — Read/Dig question wait — 22932 ms; mole visible |
| 18,593 | Day 3 — Read/Tutor reply under failed save — 18593 ms |
| 17,914 | Day 4 — Read/Dig restart check 2: questions ready — 17914 ms; mole visible. |
| 1,851 | Day 2 — Add inline formula PDF — 1851 ms |
| 904 | Day 1 — Review start — 904 ms |
| 840 | Day 3 — Add notebook with named authors — 840 ms |
| 452 | Phone day 1 — Open phone — 452 ms |
| 250 | Day 2 — Open next day — 250 ms |
| 198 | Phone day 2 — Open phone day 2 — 198 ms |
| 191 | Day 4 — Open day 4 — 191 ms |
| 179 | Day 3 — Open day 3 — 179 ms |
| 128 | Phone day 3 — Undo collection while drawer open — 128 ms |
| 119 | Phone day 2 — Retry still-offline import — 119 ms |
| 114 | Phone day 2 — Retry recovered import — 114 ms |
| 99 | Phone day 1 — Mark two sources done — 99 ms |
| 96 | Phone day 4 — Undo collection while drawer open — 96 ms |
| 89 | Phone day 4 — Mark done repeat keeps selection — 89 ms |
| 69 | Day 2 — Review 1000 for 1,000 — 69 ms |
| 64 | Day 1 — Add repeated PDF acknowledgement — 64 ms to Adding feedback; completion was not timed |
| 52 | Phone day 1 — Empty file refused — 52 ms |
| 45 | Day 1 — Dig initial Done acknowledgement — 45 ms |
| 44 | Day 3 — Review 1 000 for 1000 — 44 ms |
| 14 | Phone day 4 — Empty file refused repeat — 14 ms |

Separate core-log measurement: Day 1 tutor 33,469 ms across two model runs. This is not press-to-render latency. The repeated-line PDF’s 64 ms records visible Adding acknowledgement only, not import completion.

Not timed reliably: first Dig completion, repeated-line PDF completion, final comma-answer reveal, most reading/composing, and intermediate review endings. Selector timeouts and deliberate waits for UI animations are excluded.
