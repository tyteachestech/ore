# Felt slow

Host `performance.now()` intervals, including Playwright overhead. Completion timing does not prove the absence of an initial acknowledgement. Timed-out selectors and deliberately held requests are excluded.

| Day | Action / endpoint | ms |
|---|---|---:|
| 4 | Open day 4 | 2537 |
| 1 | Open day 1 | 1147 |
| 1 | External link fallback | 877 |
| 3 | Open day 3 | 762 |
| 2 | Open day 2 | 731 |
| 4 | Controlled link to readable source | 632 |
| 1 | Paste long reading source | 526 |
| 3 | Empty source review explanation | 458 |
| 3 | Add controlled article link | 381 |
| 2 | Open feed post | 149 |
| 3 | Follow retry after reconnect | 104 |
| 1 | Wrong Fact check | 81 |
| 3 | Finish recall without AI | 78 |
| 2 | Follow controlled feed | 68 |
| 1 | Later | 63 |
| 1 | Typed Fact check without AI | 62 |
| 1 | Again to next exercise | 60 |
| 4 | Repeat Follow retry | 53 |
| 3 | Mid-add network failure feedback | 38 |
| 2 | Search saved feed article | 35 |
| 1 | Short Fact wrong check | 34 |
| 4 | Repeat mid-add failure feedback | 30 |
| 1 | Outline chapter 8 | 18 |
| 3 | Mid-feed network failure feedback | 9 |
| 4 | Repeat mid-feed failure feedback | 4 |

“Add controlled article link” ends when the Add sheet closes, not when the source is ready. “Outline chapter 8” measures opening the outline only. Network failure intervals begin at abort, not at the initial Add/Follow press.
