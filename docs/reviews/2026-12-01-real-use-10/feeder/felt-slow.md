# Felt slow

Each row is an action-to-endpoint measurement using performance.now. Failed selector waits are excluded. Opening a dialog or showing cached rows is not network completion.

| Day | Action | ms |
|---|---|---:|
| 2 | Mac real Fact grade (bridge performance.now) | 11104 |
| 1 | Phone D1 follow with relay | 1358 |
| 5 | D5 retry feed delayed | 1326 |
| 5 | Mac confirm preview 2 | 1321 |
| 3 | D3 newsletter opens | 1316 |
| 1 | D1 OPML import | 1308 |
| 4 | Phone follow https://www.oneusefulthing.org/feed | 1161 |
| 4 | Phone follow https://jvns.ca/ | 1144 |
| 4 | Phone D4 newsletter opens | 867 |
| 1 | Phone D1 open sqlite | 859 |
| 5 | Mac confirm preview 1 | 841 |
| 4 | D4 refollow Julia | 837 |
| 2 | D2 Later post ready | 832 |
| 2 | Phone D2 read Later | 824 |
| 4 | D4 open SQLite essay | 818 |
| 1 | D1 open sqlite post | 814 |
| 2 | D2 mute Quoting | 806 |
| 2 | Phone D2 reopen Later | 695 |
| 3 | Phone D3 refollow | 648 |
| 4 | Phone D4 YouTube feed retry | 327 |
| 5 | Phone D5 failed feed retry | 304 |
| 5 | D5 failed read 1 | 286 |
| 5 | D5 failed read 2 | 266 |
| 5 | Phone D5 SQLite essay | 226 |
| 3 | D3 refresh recovery | 198 |
| 2 | D2 Feed to Later usable | 196 |
| 2 | Phone D2 mute Quoting | 66 |
| 1 | follow https://simonwillison.net/atom/everything/ | 44 |

The 44 ms follow is palette dismissal/acknowledgment only. The 198 ms recovery is cached rows ready while refresh continues. The 1,326 ms retry includes 1,200 ms injected delay. AI grade timing comes from the bridge mock performance.now log. No timing includes screenshot capture.
