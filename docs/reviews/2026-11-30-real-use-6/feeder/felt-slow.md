# Felt slow

Wall-clock intervals measured with performance.now(), slowest first. UI timings include Playwright dispatch and readiness polling; they are not first-paint estimates. Injected delays and invalid endpoints are labeled. Backend intervals overlap UI waits and must not be added to them.

## UI and explicitly observed waits

| ms | Action | Qualification |
|---:|---|---|
| 19,622 | D4 recall feedback success | bridge duration; visible AI wait |
| 14,123 | D3 recall feedback success | bridge duration; visible AI wait |
| 14,052 | D2 recall feedback failure | bridge duration; visible AI wait |
| 7,026 | D4 Open / slow refresh and read | UI action to named endpoint |
| 4,812 | D3 automatic feed refresh | injected 3000 ms delay; Checking shown |
| 3,500 | D3 Open / failed Feed retry | UI action to named endpoint |
| 3,491 | D3 Open / failed Feed retry repeat | UI action to named endpoint |
| 3,451 | D3 Open / repeated slow Feed blank until data | UI action to named endpoint |
| 3,175 | D3 initial Feed read | injected 3000 ms delay; blank screen |
| 2,140 | D4 Phone / follow via network relay | UI action to named endpoint |
| 1,932 | D3 Read / datasette-charts 0.5a0 opens | UI action to named endpoint |
| 1,891 | D3 Read / datasette-charts-pie opens | UI action to named endpoint |
| 1,863 | D4 Phone / follow podcast | UI action to named endpoint |
| 1,843 | D4 Read / newsletter opens | UI action to named endpoint |
| 1,826 | D3 Add / discover refollow | UI action to named endpoint |
| 1,815 | D4 Add / discover refollow | UI action to named endpoint |
| 1,809 | D1 Add / follow Changelog podcast | UI action to named endpoint |
| 1,806 | D1 Add / discover Changelog podcast | UI action to named endpoint |
| 1,802 | D2 Add / discover refollow Computerphile | UI action to named endpoint |
| 1,684 | D4 Phone / follow newsletter | UI action to named endpoint |
| 1,391 | D2 Read / sqlite-utils post opens | UI action to named endpoint |
| 1,324 | D4 Add / follow confirmed refollow | UI action to named endpoint |
| 1,318 | D1 Add / no-feed refusal | UI action to named endpoint |
| 1,315 | D1 Add / blog discovery | UI action to named endpoint |
| 1,313 | D3 Add / follow refollow | UI action to named endpoint |
| 1,309 | D2 Add / follow refollow Computerphile | UI action to named endpoint |
| 1,308 | D4 Add / follow refollow | UI action to named endpoint |
| 1,305 | D1 Add / discover tracking blog | UI action to named endpoint |
| 1,304 | D4 Add / discover confirmed refollow | UI action to named endpoint |
| 1,299 | D1 Add / follow One Useful Thing | UI action to named endpoint |
| 1,299 | D1 Add / follow Computerphile | UI action to named endpoint |
| 1,297 | D1 Add / no-feed refusal repeated | UI action to named endpoint |
| 1,296 | D1 Add / discover One Useful Thing | UI action to named endpoint |
| 1,292 | D1 Add / discover duplicate blog | UI action to named endpoint |
| 1,292 | D1 Add / discover Computerphile | UI action to named endpoint |
| 1,156 | D4 Phone / follow Julia | UI action to named endpoint |
| 850 | D4 Phone / follow Simon refusal | UI action to named endpoint |
| 829 | D1 Add / follow Simon Atom | UI action to named endpoint |
| 827 | D4 Phone / read sqlite post | UI action to named endpoint |
| 815 | D1 Add / follow duplicate blog | UI action to named endpoint |
| 806 | D1 Add / follow tracking blog | UI action to named endpoint |
| 802 | D1 Add / follow Julia Evans | UI action to named endpoint |
| 523 | D2 repeat Read / mark 33 posts read | UI action to named endpoint |
| 314 | D4 Open / failed refresh shown | UI action to named endpoint |
| 214 | D2 Open / open Feed | UI action to named endpoint |
| 49 | D4 Phone / follow refusal repeat | INVALID endpoint; excluded |
| 41 | D4 Read / datasette-mcp opens | INVALID endpoint; excluded |
| 38 | D2 Read / submit recall to wait state | UI action to named endpoint |

## All captured bridge intervals

Response-header timing (the bridge returns completed JSON), captured from D2 after the first recall began. Background enrichment does not block reading. Raw compact records: [commands.jsonl](commands.jsonl).

| ms | Command | Result |
|---:|---|---|
| 67348 | enrich 01M8YA580R7XDPN1SPAHRS6T4Y | HTTP 200 |
| 39823 | enrich 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 34153 | enrich 01M8S5BV5F959VRJ1F6Q9M6SS5 | HTTP 200 |
| 19623 | recall 01M8YA580R7XDPN1SPAHRS6T4Y | HTTP 200 |
| 14122 | recall 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 2805 | feed --refresh | HTTP 200 |
| 1871 | feed --refresh | HTTP 200 |
| 1446 | feed open | HTTP 200 |
| 1281 | feed open | HTTP 200 |
| 1269 | feed find | HTTP 200 |
| 1168 | feed open | HTTP 200 |
| 1035 | feed find | HTTP 200 |
| 939 | feed follow | HTTP 200 |
| 902 | feed follow | HTTP 200 |
| 899 | feed find | HTTP 200 |
| 893 | feed follow | HTTP 200 |
| 809 | feed follow | HTTP 200 |
| 739 | reimport 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 725 | feed find | HTTP 200 |
| 679 | feed open | HTTP 200 |
| 584 | feed unfollow | HTTP 200 |
| 560 | notes 01M8VQWA53NJS3M3QHV2D3NGRJ | HTTP 200 |
| 516 | feed open | HTTP 200 |
| 409 | feed close | HTTP 200 |
| 405 | feed restore | HTTP 200 |
| 404 | feed | HTTP 200 |
| 387 | notes 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 384 | feed close | HTTP 200 |
| 382 | backlinks 01M8VQWA53NJS3M3QHV2D3NGRJ | HTTP 200 |
| 368 | feed | HTTP 200 |
| 366 | highlight 01M8YA580R7XDPN1SPAHRS6T4Y | HTTP 200 |
| 331 | status 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 329 | show 01M8VQWA53NJS3M3QHV2D3NGRJ | HTTP 200 |
| 327 | ls --ids | HTTP 200 |
| 323 | feed | HTTP 200 |
| 321 | ls --archived | HTTP 200 |
| 293 | ls | HTTP 200 |
| 293 | backlinks 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 292 | highlight 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 287 | today | HTTP 200 |
| 285 | status 01M8YA580R7XDPN1SPAHRS6T4Y | HTTP 200 |
| 282 | feed unread | HTTP 200 |
| 280 | feed | HTTP 200 |
| 278 | feed unfollow | HTTP 200 |
| 273 | today | HTTP 200 |
| 273 | ls | HTTP 200 |
| 272 | feed unfollow | HTTP 200 |
| 271 | feed read | HTTP 200 |
| 264 | feed close | HTTP 200 |
| 264 | feed read | HTTP 200 |
| 264 | feed | HTTP 200 |
| 264 | feed unfollow | HTTP 500 |
| 258 | ls | HTTP 200 |
| 257 | feed set | HTTP 200 |
| 256 | feed set | HTTP 200 |
| 255 | show 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 254 | skills | HTTP 200 |
| 253 | skills | HTTP 200 |
| 246 | feed | HTTP 200 |
| 245 | inbox --import | HTTP 200 |
| 241 | recall 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 235 | annotate 01M8YA5V2QEREPF5MKD2HGW8Q9 | HTTP 200 |
| 234 | feed close | HTTP 200 |
| 232 | feed set | HTTP 200 |
| 231 | settings | HTTP 200 |
| 229 | ls | HTTP 200 |
| 229 | ls | HTTP 200 |
| 228 | feed | HTTP 200 |
| 228 | opened 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 227 | feed | HTTP 200 |
| 227 | show 01M8YA580R7XDPN1SPAHRS6T4Y | HTTP 200 |
| 227 | recall 01M8YA580R7XDPN1SPAHRS6T4Y | HTTP 200 |
| 225 | feed restore | HTTP 200 |
| 222 | feed unfollow | HTTP 200 |
| 221 | feed set | HTTP 200 |
| 219 | backlinks 01M8S5EMAZRQ5CN1DGGRQ7XZP1 | HTTP 200 |
| 218 | show 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 217 | feed set | HTTP 200 |
| 216 | ls | HTTP 200 |
| 210 | feed | HTTP 200 |
| 210 | show 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 203 | feed unread | HTTP 200 |
| 203 | ls | HTTP 200 |
| 203 | show 01M8YA580R7XDPN1SPAHRS6T4Y | HTTP 200 |
| 203 | feed | HTTP 200 |
| 202 | feed | HTTP 200 |
| 202 | inbox --import | HTTP 200 |
| 198 | ls --ids | HTTP 200 |
| 198 | feed set | HTTP 200 |
| 196 | today | HTTP 200 |
| 196 | ls | HTTP 200 |
| 196 | today | HTTP 200 |
| 196 | ls --ids | HTTP 200 |
| 194 | feed | HTTP 200 |
| 194 | feed unfollow | HTTP 200 |
| 193 | backlinks 01M8YA580R7XDPN1SPAHRS6T4Y | HTTP 200 |
| 193 | ls | HTTP 200 |
| 192 | ls | HTTP 200 |
| 192 | show 01M8YA7DD1WFE6AZTC8R3FNPMR | HTTP 200 |
| 190 | status 01M8S5BV5F959VRJ1F6Q9M6SS5 | HTTP 200 |
| 190 | today | HTTP 200 |
| 189 | ls | HTTP 200 |
| 188 | ls | HTTP 200 |
| 187 | today | HTTP 200 |
| 187 | ls | HTTP 200 |
| 187 | ls --archived | HTTP 200 |
| 186 | ls --archived | HTTP 200 |
| 186 | feed restore | HTTP 200 |
| 185 | feed set | HTTP 200 |
| 185 | ls | HTTP 200 |
| 184 | feed set | HTTP 200 |
| 182 | backlinks 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 181 | ls | HTTP 200 |
| 181 | ls | HTTP 200 |
| 181 | feed | HTTP 200 |
| 181 | ls | HTTP 200 |
| 180 | feed | HTTP 200 |
| 180 | feed | HTTP 200 |
| 178 | feed | HTTP 200 |
| 177 | feed read | HTTP 200 |
| 177 | today | HTTP 200 |
| 177 | feed | HTTP 200 |
| 174 | feed | HTTP 200 |
| 173 | feed set | HTTP 200 |
| 170 | feed | HTTP 200 |
| 167 | today | HTTP 200 |
| 167 | today | HTTP 200 |
| 166 | settings | HTTP 200 |
| 166 | ls | HTTP 200 |
| 166 | feed | HTTP 200 |
| 165 | ls --archived | HTTP 200 |
| 165 | feed | HTTP 200 |
| 163 | show 01M8S5EMAZRQ5CN1DGGRQ7XZP1 | HTTP 200 |
| 163 | ls | HTTP 200 |
| 162 | feed | HTTP 200 |
| 146 | ls --archived | HTTP 200 |
| 146 | feed close | HTTP 200 |
| 141 | notes 01M8VQRMQQW5N980J3WD3V9KRS | HTTP 200 |
| 140 | feed | HTTP 200 |
| 139 | notes 01M8YA580R7XDPN1SPAHRS6T4Y | HTTP 200 |
| 136 | today | HTTP 200 |
| 135 | annotate 01M8VQS51V0ZSCF3NG2MWJ6GNQ | HTTP 200 |
| 131 | today | HTTP 200 |
| 130 | feed read | HTTP 200 |
| 127 | notes 01M8YA7DD1WFE6AZTC8R3FNPMR | HTTP 200 |
| 124 | feed | HTTP 200 |
| 123 | ls | HTTP 200 |
| 119 | feed close | HTTP 200 |
| 113 | feed | HTTP 200 |
| 111 | backlinks 01M8YA7DD1WFE6AZTC8R3FNPMR | HTTP 200 |
| 108 | feed | HTTP 200 |
| 108 | feed | HTTP 200 |
| 102 | notes 01M8S5EMAZRQ5CN1DGGRQ7XZP1 | HTTP 200 |
| None | recall 01M8S5BV5F959VRJ1F6Q9M6SS5 | HTTP 500 |
