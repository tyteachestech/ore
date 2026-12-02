# Measured action intervals

These use Node performance.now around Playwright actions. They include automation and animation waits, not just app processing. Navigation measurements stop at load, not necessarily usable content. The live-feed interval deliberately includes a 1,000 ms observation pause. Later includes a 100 ms observation pause. They are not evidence of an unresponsive press.

| Day | Action | ms |
|---|---|---:|
| 4 | Follow feed response | 1057 |
| 2 | Day 2 reload | 547 |
| 5 | Day 5 add text | 473 |
| 5 | Day 5 reload | 472 |
| 1 | Launch | 453 |
| 1 | Open review picker | 365 |
| 1 | Launch | 273 |
| 3 | Day 3 reload | 249 |
| 2 | Day 2 Good to next exercise | 232 |
| 4 | Day 4 rate Good | 202 |
| 4 | Day 4 reload | 177 |
| 4 | Follow fixture feed | 155 |
| 1 | Add text to readable source | 146 |
| 4 | Day 4 check answer | 127 |
| 1 | Later to next question | 114 |
| 2 | Phone Fact check | 86 |
| 1 | Rate Good | 76 |
| 5 | Day 5 Good | 63 |
| 3 | Day 3 Again to next exercise | 62 |
| 1 | Commit source rename | 54 |
| 1 | Start first exercise | 50 |
| 5 | Day 5 check answer | 44 |
