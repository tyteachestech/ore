# Recorded action intervals

Completion/dispatch intervals measured with page performance.now(). They include automation overhead; they are not first-paint measurements. Reload crosses performance-clock origins, so its 1011 ms reading is approximate and excluded from precise ranking. 13/39 ms early clipboard attempts are invalid driver-focus samples and excluded.

| Day | Action | ms |
| --- | --- | ---: |
| 3 | D3 close with injected 2500 ms save | 2721 |
| 2 | D2 reload skill note | 1011 |
| 2 | D2 rate Again and leave | 848 |
| 1 | D1 rate Again and leave | 837 |
| 1 | D1 create diagram | 290 |
| 3 | D3 source diagram link to Learning | 83 |
| 1 | D1 start review | 50 |
| 1 | D1 selected paste across | 9 |
| 1 | D1 selected paste within | 7 |
| 1 | D1 redo move | 4 |
| 1 | D1 undo move | 3 |
| 2 | D2 rename then R attempt 2 | 2 |
| 2 | D2 rename then R attempt 1 | 1 |

The 45-second review timeout waited for a rating while confidence was still required. It was a driver sequencing mistake, not a measured AI wait.
