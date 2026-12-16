# Everyday reliability

[Project and acceptance tests](https://github.com/tyteachestech/ore/issues/825) · [Full ledger](findings.md) · [Benchmarks](../guides/bench.md)

## Regressions a learner could encounter

A newly discovered bug can be old. This index records a change that lost earlier behavior, its consequence and the guard. The ledger holds the reproduction and status. These examples reached merged code. The evidence does not establish how many learners encountered either one.

| What changed | What the learner lost | Restoration and guard |
| --- | --- | --- |
| Copying pictures between notes [#655](https://github.com/tyteachestech/ore/pull/655) | Pasting a picture could replace the link to an existing same-named picture. Reproduced twice. | Copy before insertion [#656](https://github.com/tyteachestech/ore/pull/656). The whole-note paste journey checks the existing picture too [F1124]. |
| Merging device logs by union [#761](https://github.com/tyteachestech/ore/pull/761) | A rating deliberately removed by restoring history could silently return when another device added a review. | Compare against the common version [#762](https://github.com/tyteachestech/ore/pull/762). The two-device log test checks that the removed rating stays out [F1276]. |

For the next confirmed regression, include the earlier working example or introducing change and the guard here. Retire this index if a direct view of the ledger supplies the same separation.

## Other signals

| Evidence | Interpretation |
| --- | --- |
| A new skill stayed blank for about three minutes with fast commands [F1265]. | A delayed-read test can guard feedback and retry. It cannot establish what blocked the original window. |
| A newly built app missed the launch target [F1334]. | Count the first launch. Report time to driver and usable Home separately. |
| A loaded Mac reported a busy database while Home and Review opened [F1568]. | Exercise competing processes. Keep this separate from general launch latency. |
| A proposed speed change could drop a concurrent Quick Quiz miss from Home [F1567]. | Caught before shipping. Keep the concurrent-history test. |
| A Mac window menu offered no way back to the window [F1397]. | Usability observation. No prior working version established. |
| A shortcut in the No idea button broke the native timing walk [F-new-speed-keys]. | Test tooling. The button still worked. The timing check now exercises a label with a shortcut. |

## Starting inventory

At [40f8ddbb](https://github.com/tyteachestech/ore/tree/40f8ddbb), the ledger held 1,609 records. Of these 1,517 were fixed, 57 were open, 19 were ruled out, 10 needed a product decision and 6 recorded known limits. December 9–15 added 348 records. One change addressed 115. Since December 1, 103 first-parent commits touched production TypeScript, CSS, Rust or Swift under the application and package source trees. Of these 21 touched at least ten such files.

The 57 open records below are grouped by evidence available at that commit. A failing test still warrants investigation even if no user has reported the behavior.

| Area | Open | Findings |
| --- | ---: | --- |
| Reported waits, availability and recovery | 9 | F293, F825, F931, F956, F972, F1265, F1334, F1391, F1568 |
| Import and answer fidelity | 11 | F148, F150, F151, F152, F153, F192, F285, F390, F805, F953, F1417 |
| Other observed app behavior, including inconclusive reports | 8 | F1, F16, F49, F410, F426, F806, F1378, F1379 |
| Usability and design observations | 5 | F14, F75, F408, F1294, F1397 |
| Operational limits | 1 | F1386 |
| Automation, race investigations and tooling | 23 | F349, F515, F623, F651, F752, F798, F809, F880, F881, F896, F898, F912, F943, F973, F1102, F1257, F1266, F1351, F1402, F1405, F1425, F1439, F1585 |

## Baseline on December 15

The compiled CLI and a generated library of 953 sources took 416 ms to settle Home, 258 ms for Learning, 202 ms to open a short source and 885 ms for the scripted review start (Chromium medians, three rounds). The Mac build measures different milestones.

The original timing walk stopped at No idea because it matched the shortcut as part of the label. After the test fix at `4afd2e08`, the same application ran in Ore Nightly with 10,000 exercises, 9,530 due and 15 cached posts from a stopped local server. Each column below is a separate process launch.

| Time in ms | First | 2 | 3 | 4 | 5 | Target |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Driver responds | 1,805 | 395 | 385 | 389 | 379 | diagnostic |
| Start review usable | **2,304** | 1,097 | 1,064 | 1,089 | 1,078 | < 1,500 |
| Learning sources visible | 176 | 165 | 174 | 161 | 168 | < 300 |
| Cached Feed post visible | 83 | 81 | 85 | 83 | 100 | < 500 |
| Saved article visible | 73 | 65 | 65 | 64 | 64 | < 250 |
| Review picker visible | 44 | 46 | 42 | 43 | 44 | < 100 |
| Confirm to first exercise | 404 | 418 | 407 | 408 | 424 | < 500 |
| Rating to next exercise | 82 | 76 | 74 | 77 | 73 | < 150 |

The first launch missed its target before the driver answered. This timing alone cannot identify the process that held it up. The Start review milestone means the button is usable. Choosing what to review and reaching the first exercise takes additional time.

Counting reads separately with a CLI file probe, the active list and archive each read all 953 documents. On Learning, questions ran twice, each reading 953 documents and 533 highlight logs. Tries read 953 documents and 91 logs. Backlinks read 177 documents and notes. Trying now read 953 documents and 533 logs. Even an empty Feed read 953 documents. Today read one document and 13 review logs. File counts and elapsed times were collected in separate runs.

## Checking the smaller screens

Reader now delegates document reads and wake recovery to `reader-source.ts`. Review delegates first attempts, checks in flight and rating suggestions to `review-checks.ts`. These modules do not write ratings. The session and the scheduler still take the learner’s choice. [Import Undo and Redo](2026-12-15-import-undo.md) cover the shared import paths.

In a fault experiment, each test process loaded one modified module. The unchanged tests in `reader-source.test.ts` and `review-checks.test.ts` rejected each fault. The unmodified modules passed.

| Boundary | Faults caught | What stays in the browser |
| --- | ---: | --- |
| Reader | 5 | A stale filing overwrote a newer one, a changed body reused old ranges, a later success left an error, an obsolete read landed, or a draft overwrote a changed note. The browser still checks the visible picker, keyboard focus on an error and reopening on return. |
| Review | 7 | Attempts crossed exercises, stale checks cleared a new wait, moving on left the wait active, different key points accepted old marks or a wrong count, or a retry or hint suggested Good. The browser still checks Later, the rating bar, selection and actual grade requests. |

A thirteenth fault turned an unavailable wording check into a miss. Two browser journeys and the headless test all failed. The existing retry journey now uses an explicit timeout and checks the actual text and keyboard focus. A headless test checks the unchanged second answer and the absence of a suggestion [F1106]. This retires the separate failed-wording journey. The cross-exercise regression still runs in the browser because it verifies that Later starts a fresh check on the next exercise.
