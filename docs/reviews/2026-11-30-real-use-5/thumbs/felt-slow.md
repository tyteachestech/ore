# Felt slow

All 31 retained measurements, slowest first. Node `performance.now()` surrounds each action and its stated readiness check. A completed action taking over 100 ms does not prove absent acknowledgement. Paste timings measure event-handler completion, not final paint; holds include 650 ms deliberately spent holding; swipe includes 250 ms settling. Reload navigation alone is not full readiness. Invalid locator waits and screenshots are excluded.

| Day | Action / endpoint | ms |
|---|---|---:|
| 5 | Failed source note save to error | 1869 |
| 5 | Second failed source note save | 1356 |
| 4 | Open day 4 | 1336 |
| 2 | Open day 2 | 1327 |
| 1 | Open day 1 | 730 |
| 3 | Hold and drag across two paragraphs | 711 |
| 5 | Drag across a closed Notes fold | 705 |
| 5 | Open day 5 | 681 |
| 3 | Open day 3 | 675 |
| 1 | Add temporary text | 450 |
| 4 | Swipe source left to archive | 435 |
| 5 | Queue real link; Add sheet closes | 385 |
| 1 | Type source note | 383 |
| 4 | Start review day 4 | 379 |
| 1 | Failed link to fallback | 271 |
| 5 | Queue EPUB; Add sheet closes | 232 |
| 3 | Review newly highlighted source | 191 |
| 5 | Reload navigation completes (not full note readiness) | 189 |
| 2 | Type skill note | 163 |
| 2 | Create skill | 121 |
| 4 | Review phone source next day | 120 |
| 4 | Save edited exercise | 105 |
| 5 | Import fold reading to usable row | 86 |
| 1 | Duplicate file to Home | 78 |
| 4 | Rate Again day 4 | 74 |
| 5 | Rate Again day 5 | 61 |
| 5 | Retry note save | 48 |
| 1 | Open Add | 44 |
| 1 | Open source note | 35 |
| 2 | Paste rich text | 33 |
| 2 | Paste long plain note | 20 |
