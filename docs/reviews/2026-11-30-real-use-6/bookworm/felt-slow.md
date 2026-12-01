# Felt slow

Successful action endpoints, measured with `performance.now()`; the two AI backend durations come from the page bridge's own performance timer. Includes automation round trips. Opening the first book to `.doc` is not a full-paint measure. The scroll loop includes 960 ms intentional pauses. Failed selectors, screenshots and the invalid footnote/late-AI probes are excluded.

| Day | Device/action | Milliseconds |
|---|---|---:|
| 2 | Mac finish key-points backend (visible wait) | 23,154 |
| 2 | Mac finish answer check backend | 12,251 |
| 2 | Phone fast scroll 12 swipes proxy (includes 960 ms dwell) | 1,051 |
| 2 | Phone day2 reopen long book | 954 |
| 4 | Phone day4 long-book reopen | 880 |
| 1 | Mac batch import acknowledgement | 818 |
| 3 | Mac source-review Again save | 809 |
| 2 | Mac day2 long-book reopen | 503 |
| 4 | Phone Japanese book opening | 475 |
| 4 | Phone day4 chapter06 jump | 444 |
| 3 | Phone day3 chapter05 jump | 436 |
| 2 | Phone day2 chapter03 jump | 431 |
| 2 | Phone day2 chapter04 jump | 425 |
| 2 | Mac outline reveal by hover | 420 |
| 3 | Phone nested book opening | 417 |
| 4 | Phone Japanese chapter02 jump | 373 |
| 1 | Mac long-book opening | 359 |
| 2 | Mac finish Done to finished | 332 |
| 1 | Phone river import | 306 |
| 1 | Phone long book open from search | 236 |
| 2 | Phone source review empty feedback | 206 |
| 1 | Phone increase text size | 97 |
| 3 | Phone day3 chapter05 outline open | 82 |
| 1 | Phone outline chapter 01 jump | 80 |
| 1 | Phone Find chapter end | 73 |
| 2 | Phone day2 chapter03 outline open | 72 |
| 2 | Phone day2 chapter04 outline open | 72 |
| 1 | Mac Find footnote paragraph | 71 |
| 3 | Phone finish nested Done | 62 |
| 2 | Phone write highlight note | 57 |
| 1 | Phone footnote preview | 53 |
| 1 | Mac contents chapter02 jump | 52 |
| 4 | Phone Find figure and table | 52 |
| 3 | Phone finish recall continue | 50 |
| 1 | Phone import nested | 49 |
| 4 | Phone day4 chapter06 outline open | 49 |
| 1 | Mac Find distant first match | 49 |
| 1 | Phone Find day1 reading place | 47 |
| 2 | Phone day2 Find reading | 45 |
| 1 | Phone contents chapter 02 jump | 42 |
| 1 | Phone return from contents | 42 |
| 1 | Mac Find notes fold | 42 |
| 4 | Phone day4 Find end of chapter | 41 |
| 1 | Phone import japanese | 40 |
| 3 | Phone day3 Find | 39 |
| 4 | Phone Japanese chapter02 outline open | 36 |
| 1 | Mac Find chapter02 | 35 |
| 3 | Phone nested detailed case jump | 32 |
| 2 | Mac day2 footnote Find | 31 |
| 4 | Mac Find figure and table | 23 |
| 4 | Phone Japanese Find first match | 22 |
| 3 | Mac Japanese Find chapter03 | 19 |
| 4 | Phone image reopen Find | 19 |
