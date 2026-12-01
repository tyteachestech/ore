# Felt slow

Measured with performance.now around UI actions. Opening a result means its palette closed, not that the broken destination became usable. Exercise-save timing stops at the optimistic list; it is not disk latency. The duplicate observer of the same Dig request was removed.

| Day | Action | Milliseconds |
|---|---|---:|
| 1 | Dig questions two key points | 109,821 |
| 2 | Dig answer feedback | 70,485 |
| 1 | Review first exercise | 840 |
| 1 | Again saved and next exercise | 220 |
| 2 | Open renamed skill search result | 70 |
| 1 | Start review opens | 63 |
| 1 | Exercise edit saves | 55 |
| 4 | Retry skill note write | 54 |
| 4 | Fact answer check | 41 |
