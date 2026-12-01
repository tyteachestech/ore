# Every measured wait, slowest first

Completion times use page performance.now() around the action and the named UI condition. The 98 s row is an observation lower bound, not completion. Most measurements do not isolate first feedback. Selector timeouts are driver errors and are not app completion timings. The initial “D1 review usable” 50 ms measurement only reached the loading container and is excluded. Screenshots and deliberate 5 s end-animation inspection pauses are not action latency.

| Action | ms |
|---|---:|
| D4 Explain still checking (observed lower bound; not completion) | 98,000 |
| D7 real Explain grade observation (lower bound if still checking) | 15,054 |
| D2 real Fact grade | 12,473 |
| D5 ending delayed session | 3,969 |
| D6 ending delayed session | 3,652 |
| D5 delayed rating then Esc to ending (2200 ms injected) | 2,987 |
| D6 first exercise | 1,347 |
| D5 first exercise | 1,343 |
| D7 pending rate Good | 968 |
| D2 first exercise | 847 |
| D2 reopen first exercise | 845 |
| D5 return first exercise | 844 |
| D5 resume first exercise | 843 |
| D1 first exercise | 841 |
| d1 end | 836 |
| D3 start retry | 835 |
| d3 end | 833 |
| d6-first end | 832 |
| d2 end | 827 |
| D3 later visit first exercise | 827 |
| d1-final end | 806 |
| Phone D2 first exercise | 540 |
| Phone D1 first exercise | 506 |
| Phone D7 first exercise | 501 |
| Phone D2 first exercise | 499 |
| Phone D4 first exercise | 494 |
| Phone D6 first exercise | 479 |
| Phone D5 first exercise | 471 |
| Phone D3 first exercise | 465 |
| Phone D1 first exercise | 456 |
| D5 rate Good | 327 |
| D4 rate Good | 326 |
| D4 rate Good | 320 |
| D7 rate Good | 310 |
| D3 rate Again | 295 |
| D6 rate Good | 282 |
| D7 rate Good | 272 |
| D3 rate Good | 262 |
| D2 rate Hard | 259 |
| D2 rate Easy | 259 |
| D4 rate Good | 257 |
| D6 rate Good | 257 |
| D1 rate Good | 250 |
| D3 rate Good | 250 |
| D3 rate Good | 248 |
| D3 rate Good | 247 |
| D6 rate Again | 246 |
| D2 rate Good | 243 |
| D3 rate Good | 243 |
| D1 rate Hard | 237 |
| D2 failed rating | 231 |
| D2 delete new exercise | 176 |
| D3 rate Good | 176 |
| D6 rate Hard | 171 |
| D5 rate Good | 166 |
| D4 quick rate Good | 165 |
| D1 rate Again | 161 |
| D2 rate Good | 148 |
| D1 picker | 129 |
| D5 picker | 117 |
| D5 resume picker | 115 |
| D2 picker | 113 |
| D2 reopen picker | 107 |
| Phone D1 end | 105 |
| D6 picker | 104 |
| Phone D1 toast rate Good | 104 |
| Phone D1 rate Good | 101 |
| Phone D1 picker | 99 |
| Phone D5 end | 99 |
| Phone D6 end | 99 |
| Phone D7 end | 99 |
| Phone D6 picker | 95 |
| D1 start picker | 94 |
| Phone D2 picker | 94 |
| Phone D2 picker | 89 |
| Phone D3 rate Good | 89 |
| Phone D5 rate Good | 88 |
| Phone D1 toast rate Good | 85 |
| Phone D5 picker | 85 |
| Phone D7 rate Good | 84 |
| D3 later visit picker | 82 |
| D5 return picker | 82 |
| Phone D2 rate Again | 82 |
| Phone D3 rate Good | 80 |
| Phone D3 end | 80 |
| Phone D4 rate Good | 80 |
| Phone D6 rate Again | 80 |
| Phone D7 rate Good | 80 |
| Phone D4 end | 79 |
| Phone D2 end | 78 |
| Phone D5 rate Again | 78 |
| Phone D3 rate Good | 77 |
| Phone D1 toast rate Good | 76 |
| Phone D3 rate Good | 76 |
| Phone D5 rate Hard | 75 |
| Phone D6 rate Good | 75 |
| Phone D6 rate Hard | 75 |
| Phone D3 picker | 74 |
| Phone D3 rate Good | 74 |
| Phone D4 rate Again | 74 |
| Phone D2 rate Hard | 73 |
| Phone D2 rate Good | 71 |
| Phone D7 rate Good | 71 |
| Phone D4 rate Hard | 70 |
| Phone D7 picker | 70 |
| Phone D1 picker | 68 |
| Phone D4 picker | 68 |
| D3 failed ending | 67 |
| Phone D3 rate Good | 67 |
| Phone D1 rate Hard | 66 |
| Phone D7 rate Good | 66 |
| D2 second try | 63 |
| D1 confidence resumes check | 43 |
| Phone D2 no-AI wording check | 38 |
| Phone D1 hint | 37 |
| D1 second hint | 34 |
| D1 hint | 23 |
| D1 hint | 20 |
