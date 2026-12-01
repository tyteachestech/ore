# Felt slow

Action-to-ready times measured with performance.now(). Phone file timings end when the source is available in the list; Mac file timings end when Add closes. They are not all first-paint timings.

| Wait | Day | Action |
| ---: | --- | --- |
| 12,423 ms | 1 | Review → real answer check |
| 3,322 ms | 1 | Add → scan.pdf |
| 2,305 ms | 2 | Add → river-scan.pdf |
| 1,825 ms | 1 | Add → paper.pdf |
| 1,800 ms | 4 | Add → tables.pdf |
| 1,304 ms | 1 | Add → textbook.pdf |
| 833 ms | 1 | Review → Good and leave |
| 829 ms | 1 | Review → begin selected skills |
| 802 ms | 2 | Add → field-book.epub |
| 798 ms | 2 | Add → front-matter.epub |
| 797 ms | 2 | Add → river-log.xlsx |
| 797 ms | 1 | Add → deck.pptx |
| 795 ms | 4 | Add → river-results.ipynb |
| 795 ms | 2 | Add → river-lab.ipynb |
| 533 ms | 2 | Read → spreadsheet cell exercise |
| 299 ms | 1 | Read → finish scan |
| 171 ms | phone 2 | Phone Add → river-lab.ipynb |
| 144 ms | phone 1 | Phone Add → textbook.pdf |
| 122 ms | phone 2 | Phone Add → river-log.xlsx |
| 116 ms | phone 2 | Phone Add → field-book.epub |
| 93 ms | phone 1 | Phone Add → deck.pptx |
| 57 ms | phone 2 | Phone Add → front-matter.epub |
| 56 ms | phone 2 | Phone Add → river-results.ipynb |
| 25 ms | phone 2 | Phone Read → Find Observation 23 |
| 8 ms | 2 | Read → Find Observation 23 (valid count) |

Excluded: the 1,516 ms first Find measurement waited on a nonexistent test selector. The phone scan observation at 1,277 ms includes an intentional 1,200 ms inspection pause. Selector timeouts, screenshots, terminal-input recovery and explicit settling waits are tester overhead, not product latency.

The 12,423 ms real answer check showed a waiting state. PDF page reading, prequestions and recall/quiz AI also ran in the background; no reliable end-to-end time was captured for those jobs. No blank wait over one second was confirmed. First visual acknowledgement within 100 ms was not comprehensively instrumented.
