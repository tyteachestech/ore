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

## Repeating the browser benchmark

Three compiled rounds on the 953-source fixture gave the following medians. These include waiting for each screen to settle in Chromium. Use the separate Mac and phone tests below for time to the first usable content.

| Step in ms | Baseline | `44afe4f8` | `b61ed7b8` |
| --- | ---: | ---: | ---: |
| Home | 416 | 224 | 226 |
| Learning | 258 | 168 | 165 |
| Open short source | 202 | 160 | 167 |
| Start review | 885 | 393 | 390 |

## What a second visit reads

The same generated library of 953 sources was used before the work and at `f22e5e72`. A Bun preload counted calls to synchronous file reads under that library, with the CLI run separately for each command. These counts describe which files were opened. The timed builds ran without the probe.

| Command | Original reads | With the index current |
| --- | --- | --- |
| Active and archived sources | 953 documents per list, 1,906 in total | One combined list, no document reads |
| Learning questions | 953 documents and 533 annotation logs | No documents or annotation logs |
| Learning attempts | 953 documents and 91 annotation logs | No documents or annotation logs |
| Current attempts | 953 documents and 533 annotation logs | No documents or annotation logs |
| Learning backlinks | 177 documents and 177 notes | No documents or notes |
| Feed | 953 documents | No documents, including the saved-only read |
| Home | 13 review logs | All 13 review logs, so the next rating counts |

The saved list checked one path and the saved Feed checked four. Neither read any source metadata from disk. Full reconciliation still checks directory entries and file stamps. With the old index discarded the first catalog build and the first combined queue and search build each read the 953 documents. This is a real cost on an initial import, after a schema change or after deleting the index. Files remain authoritative. Repeating the commands with that index in place gave the results above.

## Phone in WebKit

The comparison used the same APFS copy operation on a generated library with 10,000 exercises, 9,530 due. A fresh WebKit page at 390 × 844 points used the phone build with touch and the stress test’s file service. It opened Feed online once, cut off publication requests, then reopened five times. The table reports the median and the slowest of those five rounds. A reload retained the phone cache.

| Experience in ms | Before at 40f8ddbb | After at f22e5e72 |
| --- | ---: | ---: |
| First visit to the copied folder | **2,381** | **2,370** |
| Reopen to usable Start review | 1,182 / 1,265 | 1,140 / 1,144 |
| Learning sources and questions | 255 / **307** | 159 / 212 |
| Cached post while offline | No post within 2,200 in five attempts | 15 / 23 |
| Downloaded article | 219 / 231 | 171 / 184 |
| Start review to picker | 49 / 55 | 45 / 48 |
| Confirm to first exercise | 397 / 413 | 378 / 400 |

The freshly copied folder missed the launch target [F-new-phone-cold-files]. The trace spent about 1.4 seconds between listing the files and finishing the initial phone read, against about 250 ms on a later visit. The host’s file cache matters here. These are WebKit measurements on the Mac. They do not establish speed on a physical iPhone.

The repeatable `bun run bench:ux --phone --rounds 5` check uses the folder just created and indexed by its seed commands. The first launch took 1,406 ms at `f22e5e72`. Its slowest offline round for each operation took 1,142 ms to start, 172 ms for the skill, 16 ms for Feed, 200 ms for the article, 43 ms for the picker, 467 ms for the first exercise and 37 ms for the next one. Before reducing work in the list behind the Reader, the same check failed on an article taking 304 ms.

Repeating that check at `44afe4f8` after correcting the phone file scans gave 1,370 ms on first launch. The slowest of five offline rounds took 1,102 ms to start, 167 ms for Learning, 15 ms for Feed, 203 ms for the article, 40 ms for the picker, 412 ms for the first exercise and 38 ms for the next exercise.

With a checked index at `1c13418e`, the seeded phone build took 1,391 ms on first launch. Its five offline reopens took 1,105, 712, 711, 711 and 697 ms. The slowest skill, Feed, article, picker, first exercise and next exercise took 184, 23, 204, 42, 414 and 36 ms. The separate APFS copy still took **2,307 ms** to open for the first time, then 1,058, 691, 603, 624 and 642 ms.

At `b61ed7b8` the same check opened a freshly generated library of 10,000 exercises, 9,531 due, in 1,165 ms. The five offline reopens took 900, 687, 732, 691 and 652 ms. The slowest results were 173 ms for Learning, 27 ms for Feed, 192 ms for an article, 50 ms for the picker, 258 ms for the first exercise and 36 ms for the next. All were under the targets. A separate two-device check held the file reads after a restart. Sources showed the previous title and replaced it with the Mac's edit once the read finished. The preview cannot confirm a deletion or authorize a write.

### Names available while the skill list loads

Holding the Skills response for a minute hid Start review even after Today finished. The queue already read those skills and could name all the choices. Today now includes the name, color, icon and priority of just the skills with exercises due. The picker uses those labels until Skills arrives. It still asks before starting and still drops a skill archived in the meantime [F-new-picker-list-wait]. The held-response test opens all four choices on iPhone. The corresponding Mac test also starts the selected review.

At `61d75624`, the 390 pt WebKit phone benchmark opened with 9,531 due in 1,167 ms. Five offline reopens took 879, 691, 684, 653 and 655 ms. The slowest skill was 211 ms, Feed 22 ms, saved article 204 ms, picker 49 ms, first exercise 265 ms and following exercise 36 ms. Every timed action used the ordinary benchmark.

With Feed, Reader and Skills able to open during a held read, the same workload at `26cc97bf` opened in 1,099 ms. Five offline reopens took 880, 674, 659, 671 and 657 ms. The slowest skill took 210 ms, cached Feed 82 ms, local article 211 ms, picker 46 ms, first exercise 259 ms and following exercise 36 ms.

The copied-folder result is sensitive to how the Mac test service reads files [F-new-phone-cold-files]. A separate experiment used the same app at `c146e43c` and the same file commands, each time on a fresh APFS copy. A single worker took 2,183 and 2,086 ms to an enabled button. Four workers took 1,117 and 1,109 ms. This measures how much the file service contributes. The original test, including its single-worker misses, remains unchanged. The real iOS shell dispatches requests together. The number of threads available depends on the device.

## Offline update in Simulator

On a disposable iPhone 14 running iOS 27.2 the test publication was stopped after the first post arrived. The saved Feed row remained visible on relaunch. Its unsaved link gave a connection error. A downloaded article, its highlights and its note opened. An edit appeared in the local Markdown and rating Again added one iPhone review. Replacing the app built from `0f8ae05c` with `36477081` changed both app and data paths. Nine checksums covering the document, note, highlights, reviews and sessions matched before and after launch. Feed still showed the saved post offline. The Simulator uses the project's test group folder. No signed-in account, physical phone or personal library was used.

With the app stopped, the Simulator’s Share sheet sent a link to the offline publication and a text file to Learning. Updating again to `e8e61796` kept the two queued requests, the original attachment and the nine earlier checksums. On launch the text was readable, with the same 157 bytes as the original. The offline link stayed available to retry. Restoring the publication and tapping Try again made exactly one request. After stopping it and restarting Ore, both documents opened from the library with their original files, final paragraphs and Learning assignment. Neither had a duplicate.

A separate transfer check used a copy of that Simulator folder, the phone’s `syncNow` code with the browser file bridge, a loopback Ore Cloud server, and a disposable Mac running the real CLI. The bridge initially skipped hidden files. Checking the resulting gap uncovered a native phone bug too. The scanner listed the skill identity file but left it unread, so a note could look empty after its folder moved [F-new-phone-skill-mark]. The native scanner and the bridge now read it with the note.

After that fix the test stopped the Mac process at the third blob response. On restart 42 files under items, skills, topics, exercises, reviews and sessions matched the original byte for byte on both devices. All 13 ratings matched. A new Mac note on the shared text came back to the phone copy. Another sync produced no conflicts. The phone’s native network transport and Keychain were outside this check.

The same Simulator then opened a skill whose folder had moved to `Work/My course`. The previous build showed an empty Habits note. At `5783ef6c` it read all 1,224 bytes, saved the extra words “ Checked offline.” and opened the 1,241-byte version after a restart. Only the expected text changed.

### iPhone index across launches

The native phone build used to parse the whole exercise collection on every launch. It now offers one local SQLite image while the files load. It checks the folder, size limit of 16 MB and SHA-256 before use. A late read loses to the first command. A missing copy, failed save or full store costs another rebuild. The copy never travels with the library. Today still checks file versions and reads review history. A changed native file identifier invalidates an entry even if the date and size are unchanged [F-new-phone-disk-version].

On the 10,000-exercise folder in the debug Simulator build, opening again previously took 1,749 and 1,573 ms from web navigation to an enabled Start review button under the touch point. With reuse it took 983 and 981 ms [F-new-phone-index-launch]. With the app closed, recording a one-minute review through the CLI took the current queue from 9,541 to 9,540. On restart the simulator used the prior index, showed the extra minute and enabled Start review in 1,080 ms. A separate replay test checks the actual count.

The first build without a saved image still took **2,101 ms**. From the host request to launch, including the debug shell and simulator startup, those four visits took **7,380**, **2,889**, **2,891** and **2,943** ms. The screen probe is an instrumented test build. These timings leave a cold-start risk and give no physical-device result.

The optimized Simulator build at `43858fba` took **1,910 ms** from web navigation with a fresh index and 1,079 ms reopening it. Including launch from the host, the same runs took **5,088** and **3,246** ms. A separate first launch with more timing points took **1,586 ms** from navigation and **4,496 ms** from the host. The folder listing took 302 ms, reading files 296 ms, parsing and indexing changes 329 ms, rebuilding the review states 119 ms and listing sources 116 ms. The test only counted Start review once the button was enabled and the touch point hit it.

At `ba74e69b`, a fresh device store in an optimized Simulator build took **1,757 ms** from web navigation and **6,028 ms** from the host request. Five reopens took 846, 843, 847, 848 and 820 ms from navigation, or 2,726–2,842 ms from the host. A 390-point WebKit run on a freshly generated library took 1,351 ms from navigation and 703–1,139 ms on offline reopens. The slowest skill, cached Feed and article took 177, 24 and 225 ms. The two starting points measure different parts of launch.

At `b61ed7b8` Ore asked for the selected folder while React loaded and used a faster parser for simple exercise headers. A fresh index took **1,525 ms** from navigation and **7,218 ms** from the host launch request. Five reopens took 849, 796, 785, 818 and 796 ms from navigation, or 2,705–2,880 ms from the host. The clock includes a frame with Start review enabled. Moving the observer into the entry script still gave **1,578 ms** on a first visit. A separate sample of the process placed 226 of the first 242 main-thread samples in the Simulator loader. The first visit still exceeds 1,500 ms [F-new-iphone-first-index]. None of these runs measures a physical phone.

A separate run of the native scanner on a disposable Mac disk read 11,726 files totaling 14.7 MB. Two first reads took 1,315 and 1,342 ms for file contents alone. Reading the same folders again took 222 and 223 ms. These are sequential file reads on the Mac. The phone requests multiple groups of files together. With 2, 4, 8 and 10 workers, separate first reads took 678, 374, 192 and 154 ms respectively, excluding listing and transfer to WebKit. A warm disk and a saved index each matter, and a fast repeat run does not establish a fast first launch.

That scanner check also revealed that the standard Mac link from `CLAUDE.md` to `AGENTS.md` blocked every upload [F-new-phone-agent-link]. The phone recognizes only that exact link at the library root, never opens it and never sends it. If it replaces a previously synced file, the other device keeps its copy. Repeating the interrupted transfer test with the link present again matched all 42 content files and 13 ratings.

At `c146e43c` the first Simulator run with a new index took 1,660 ms. Today completed at 1,390 ms. By then the listing was over a second old, so the next read checked it again. The first Skills answer arrived at 1,579 ms. Dating a scan from its completion instead would miss a file changed while the phone was asleep. That check stays in place.

At `61d75624` with the picker labels and another new index, Today finished at 1,378 ms and Start review was usable at 1,400 ms, before the following scan completed. Five reopens took 827, 792, 797, 776 and 789 ms from navigation. From the Simulator launch command these were **6,352 ms** to the first visit and **2,714–2,821 ms** to reopen. Passing the web navigation target does not establish that the launch feels this fast on a physical phone.

### Repeating a first visit

The optimized iPhone 14 Simulator app at `26cc97bf` opened with an empty index. The listing arrived at 548 ms, file contents at 884 ms, Today at 1,488 ms and an enabled Start review button at **1,536 ms** from web navigation [F-new-iphone-first-index]. Reopens took 881, 824, 807, 814 and 784 ms. From the Mac's launch request those six timings were 5,212, 2,903, 2,907, 2,789, 2,872 and 2,777 ms. The host clock includes loading the Simulator app. Neither set measures a physical phone.

I compared 160, 400 and 1,000 files per read request. In one optimized app, each size occupied each position twice across six groups. All 18 navigations used a new index. Median time to Start review was 1,014, 1,009 and 1,012.5 ms respectively. The app still asks for 400 at a time.

Reading column names once per query at `0e73b517` returned the same Today answer and row count (22,880) in the query comparison. On the optimized Simulator build a new index still took **1,705 ms** from navigation. Reopens took 840, 811, 786, 841 and 797 ms.

I tested starting the directory read earlier in a separate build. After rebooting the same Simulator before each attempt, the ordinary and earlier requests each met the target in two of four attempts. Medians were 1,497 and 1,593.5 ms. In the longest attempt the listing was ready at 800 ms but the files did not arrive until 4,370 ms. The app keeps the existing order of delivering pending shares before listing the folder.

The phone can already ask for a selected article independently. In a native test, a file provider held one batch open and the second request on the same command worker had to wait for the first [F-new-phone-native-worker]. Sending file reads to the runtime’s blocking pool let the second article finish before releasing that batch. The test checks request order. It does not establish a new launch time.

### Recovering review history on the phone

On the 10,000-exercise Simulator library, the test withheld a generated file containing one minute of study. Today stopped offering Start review, kept Continue reading available and reopened an article with its highlight. The first build reported an unnamed file and had a 33 pt retry button. At `072a9fa9` it named the missing review history and the accessibility tree measured the retry at 89 × 45 pt. A tap near the bottom edge after restoring the file brought back Start review and the minute, without relaunching.

Rating Again moved on to the next question. Undo returned to the first one. Replaying the copied logs found 13,392 active ratings and one reversal naming exactly that new rating. The restored file matched its original SHA-256. The queue had 9,540 due at 09:43 UTC and 9,541 at 10:52 UTC because a different exercise came due at 09:58:53. At the times immediately before the rating and after its Undo the counts matched.

At `33455391` an optimized Simulator build opened the same library after an update. The Mac copy of `.index/feeds.json` is separate from the phone's device store. Try again downloaded a single post from the test publication. With that server stopped and **all 15 review logs** held outside the library, a cold launch showed the downloaded post and opened a highlighted source. Today withheld Start review and offered an 89 × 45 pt retry. A tap with the folder still missing kept Review unavailable. Restoring the folder and tapping near the lower edge brought the minute and Start review back. All 15 checksums matched before the next rating.

Three copies of the library captured the result before Again, after Again and after Undo. Replaying the logs gave 13,392, 13,393 and 13,392 effective ratings. The new reversal referred to the exact new rating. At the same timestamp every effective rating and all 9,542 queue positions matched before and after. The 14 other logs stayed byte for byte identical.

## Mac after the catalog change

Five process launches of Ore Nightly at `ef21fb92` on the same size workload gave the following times. The first launch still exceeds the limit [F1334]. The driver answered after 1,556 ms, already over the whole 1,500 ms allowance. A disposable build instrumented from Rust entry through the first command also found that referring to the same Mac folder through two paths forced an unnecessary index rebuild [F-new-index-alias]. Storing paths relative to the library fixed that second problem. A database discarded on purpose still has to be rebuilt.

| Time in ms | First | 2 | 3 | 4 | 5 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Driver responds | 1,556 | 508 | 399 | 411 | 401 |
| Start review usable | **2,349** | 1,373 | 1,097 | 1,109 | 1,132 |
| Learning sources visible | 141 | 122 | 128 | 126 | 121 |
| Cached Feed post visible | 62 | 49 | 64 | 58 | 60 |
| Saved article visible | 79 | 76 | 74 | 79 | 76 |
| Review picker visible | 34 | 34 | 36 | 40 | 36 |
| Confirm to first exercise | 430 | 415 | 388 | 373 | 417 |
| Rating to next exercise | 89 | 74 | 87 | 89 | 88 |

The Nightly build had only the signature supplied by the linker. Six fresh builds timed from process creation to entry into Rust main gave 898, 922 and 952 ms in that setup and 745, 746 and 754 ms with the local release signature. These builds stopped at main. Nightly now follows the same local signing and verification steps in its own build directory [F-new-nightly-signature]. This removes a difference from the candidate, without omitting the first launch.

### Starting Review with a long queue

At `9e8eac18`, the five Mac launches took 2,249, 983, 992, 988 and 911 ms. The first driver response alone took 1,538 ms. Learning, Feed and a saved article stayed within their limits (slowest 200, 99 and 109 ms). The first exercise after confirming the picker took 554, 449, 375, 406 and 390 ms. The first round missed the 500 ms limit [F-new-mac-first-exercise].

Each exercise opens with its own read, yet the first queue response included every question. In a separate generated library with 9,542 due, `ore due --review --start --json` reduced the data sent from 3,859,468 to 1,961,639 bytes [F-new-review-queue-payload]. The ordinary `due` response still includes each question. The queue changes with time, so the comparison used the same clock for both builds at 11:19:40 and again at 11:22:10 UTC on December 16. Both times, all 9,542 IDs, positions, states, skills, due dates, recall estimates and retry flags agreed. This checks the data crossing the bridge. The screen timing must be measured separately.

### Checking Today and the opening queue together

The old session asked for Today and the queue in parallel. The iPhone executes those requests in sequence. Even a fresh index needed two file checks. `due --review --with-today --json` checks the files once and uses the same clock, skill settings, exercises and ratings for both answers [F-new-review-day-reads]. A selected skill or source can include exercises outside the ordinary queue, so its filter runs on the original set. The day keeps its own limit. Ratings, edits, Undo and each later queue request check the library again.

The first combined version computed every skill forecast before returning the first question. In 12 alternating desktop WebKit trials it took a median 384 ms, up from 353 ms. Starting Review now requests just the progress it shows and the current level, peak and solid count used by the end screen. Home and the end screen still request full forecasts. Repeating the 12 trials with this version gave 338 ms for the old path and 317 ms for the new one. Both used the same compiled CLI over the local test bridge. These trials measure time from confirming the picker to seeing a question. They exclude native startup.

Four local WebKit trials in each iPhone build at 390 points on the stress library (3,000 due) gave a median 291 ms from confirming the picker to seeing the first question and 205 ms after the change. From the first tap, including the picker, the same trials took 745 ms and 655 ms. Separate injected waits of 200, 650 and 1,200 ms confirmed that the initial check of the folder still precedes a new session. The next exercise can trigger a second scan if the first took over a second.

At 11:19:40 and 11:22:10 UTC on December 16 the previous commands and the combined command agreed on all 9,542 exercises, their positions and scheduling fields. A quick quiz, a single skill, a skill without exercises and a limit of ten also matched. Initial progress matched the corresponding fields in Today. The entire Today response used by Home and the end screen was unchanged.

### Opening a copy and competing commands

This separate Mac check ran the core on APFS copies of a generated Simulator folder with 954 sources and 10,000 exercises. Each copy changed the identities of 11,726 files. “Together” starts two commands against the same empty index and records the slower one. These are elapsed times for reconciling the index, before drawing any screen.

| Case | Before | After |
| --- | ---: | ---: |
| No previous index | 1,897 ms | 1,875 ms |
| Copied index and files | 21,682 ms | 2,263 ms |
| Together | 23,084 ms | 1,976 ms |

The second process previously repeated the entire rebuild. It now checks for another command’s work while holding the write lock. On the same copy it reconciled zero changes [F-new-racing-index]. A replacement batch previously walked the search table separately for each file. It now reads the old row numbers once [F-new-index-copy]. All three final databases passed SQLite’s quick check. Hashes of all 12,579 search rows, 954 sources, 10,000 exercises, their 10,000 schedules and all file names and types matched across the three cases. Each returned 9,541 due at the same instant. File stamps and internal row numbers are specific to each copy.

### Rechecking changed review history

Two histories had the same rating timestamps and values. A change in the saved clock offset made a 15-minute pause a same-day gap [F-new-review-zone-index]. A replacement for one of two ratings at the same instant reversed their order [F-new-review-order-index]. The old comparison kept the earlier schedule in both cases. For the second exercise, this made the due date a day late.

The stored comparison now includes each rating's UTC offset and preserves the order in the log. A library carrying the old comparison rechecks the review logs once without reindexing all the source texts. A fixture with a stale schedule needed one log refresh and no further changes on the second open. These checks compare the resulting state with a full replay by ts-fsrs. The scheduler itself did not change.

### Reading while the index is busy or read-only

An independent write lock reproduced the reported five-second wait and failure [F1568]. We still don't know who held the original lock. A review read now allows 200 ms for a competing writer. If the index stays busy or can't be updated, it checks the files against the committed scheduling rows in memory. It can also start without an index. This never replaces the writer's database or skips the check for missing or changing rating logs. An offline source retains its last known importance, even when saving a rating [F-new-temporary-priority, F-new-temporary-rating].

On a separate copy with 10,000 exercises the CLI opened 9,544 due. With another process holding the write lock and a new Good on disk, opening the queue took 472 ms and Today 497 ms. Both gave 9,543 due. The writer still saw one repetition. After it released the lock the same 9,543 IDs came back and the rating had exactly two repetitions. After Undo and making the entire library read-only, the opening queue and Today gave 9,544 again in 532 and 538 ms. Another save was refused with permission help and the hashes of all 14,251 files stayed the same [F1391]. These are separate command times, excluding window launch. The disposable copy took 3,085 ms to reconcile its changed file identities on the first open.

Mac and Linux tests cover a busy writer with an uncommitted change, a read-only index, a checkpoint with no journal files, no index and no index folder. A committed importance in the write-ahead log wins over both the older main file and the writer's uncommitted edit. A missing month's log still stops Review. Run `bun test packages/core/test/session-start-work.test.ts packages/core/test/icloud.test.ts`.

### A runtime failure before a library command

On this Apple Silicon Mac, seven different command checks stopped in Bun's JavaScriptCore startup path [F-new-bun-startup-trap]. A child running only `process.stdout.write("ready")` under `bun test` stopped with the same SIGTRAP on invocation 6,093. No library or Ore imports are needed to reproduce it. This one run cannot estimate the failure rate. A separate check with the source CLI returned five expected titles and a nonempty exercise list from each of four historical libraries. All 44 commands answered.

At 04:46:24 Pacific time the seventh test failure occurred during a check of backlinks while an iCloud note was unavailable. A separate command-line check of the same behavior passed with an existing index for both the source and signed CLI. At 04:47:59 the signed CLI itself stopped on a fresh library [F-new-signed-start]. The crash reports show one thread and the same JavaScriptCore startup frames as the standalone “ready” case. Keeping this as a separate application finding matters because the signed build had previously completed 3,200 starts.

The Mac now waits for the bundled helper to say it is ready. The helper needs a one-byte go-ahead before it can open a library. If the process closes its output before saying anything and stops with SIGTRAP, the Mac can start one replacement. A second failed start, cancellation or invalid response stops the operation. Once the helper has answered, Ore never sends the command again automatically. After an unexpected stop the message asks the learner to check whether the change was saved [F-new-bun-error-banner]. A large paste travels while the Mac reads output, so neither side fills its pipe and blocks the other [F-new-cli-pipes].

The subprocess tests force a stop before the go-ahead and after saving, and check the difference between the Mac trap status and cancellation. With the production Rust launcher and a locally signed helper, a 408,036-byte paste arrived intact. The exercise first appeared on the next day, the rating count went from zero to one and back to zero after Undo, and the same exercise returned. The source and signed helpers passed 30 commands between them across four fresh and previously indexed libraries with a missing note. In 6,400 further starts the signed helper answered each time, with no replacement needed. These results test the recovery boundary. Bun 1.4.4 can still crash at startup when invoked directly, including in tests and background jobs. The suite has no automatic retry.

Three later test failures stopped at the same runtime address before JavaScript ran. The Apple Silicon file-read counter subprocesses now use Bun's interpreter mode. All 6,400 isolated interpreter starts succeeded. The instrumentation suite passed 236 tests in 11 files. The bundled and standalone commands still use their normal runtime settings. The underlying standalone Bun failure remains open [F-new-bun-startup-trap].

A later child in the phone library tests stopped after 1 ms with the same startup stack. The isolated phone library probes now use interpreter mode on Apple Silicon too. The normal Mac file policy and the phone probes passed together, 117 tests across three files. Only those test children change their runtime.

## A verified switch to local files

The large speed fixture includes an empty Finder folder and omits 815 originals. The initial refusal named the empty folder [F-new-finder-empty-move]. At `1a9cc385` the empty folder was preserved and the missing originals still blocked the switch. Doctor now advises keeping a source folder and restoring the document when its notes remain [F-new-doctor-delete-advice].

In a disposable home, the test supplied the generated Markdown texts for those 815 mock sources and imported the intake suite’s PDF and EPUB. Doctor reported zero errors and warnings. The CLI verified and switched the 956-source library in 3.696 seconds. An independent SHA-256 comparison matched every one of 12,602 files in both trees, including the hidden history, Feed and 10,000 exercises, plus the exact CLAUDE.md link. The comparison excluded the disposable SQLite database and its journals. The test edited a title, turned off sync and requested the switch again. The title remained, the original tree still matched and the disposable recovery code was unchanged when sync was enabled again. The test used a local directory in the iCloud path layout and a loopback address.

In two local libraries, a previously synchronized note with its own readable identity could be edited while another skill folder was unavailable. A first draft waited because the hidden folder could already hold the same note after a rename. Restoration allowed the new draft to reach the other copy. Both the earlier edit and the phone’s change inside the unavailable folder survived. The old fixture treated a first draft as an identified note [F-new-sync-new-note-fixture]. The revised checks passed on Mac and Linux.

## Release rehearsal

Two local Mac bundles from separate source archives at `dd7df754` and `e8e61796` passed strict signature and identifier checks. The second build ran the release WebKit smoke test with its own compiled CLI. The gate still requires current checks and local timings before a real installation.

A separate experiment on a newly signed test build timed the operating-system work before Rust main. Checking its helper in an empty library took 856 ms for initialization and 35 ms for Today. The app then reached main in 6 ms. A fresh copy made with `ditto` took 1,215 ms to reach main. On another copy the helper checks took 1,289 and 29 ms, then the first app invocation after the move reached main in 6 ms. These measurements stop before the window opens. Preparing a copy changes when the cost occurs. An unmanaged copy can still pay it on first open.

The local build, Nightly and CI now exercise the helper **inside** the app. They check that it accepts the Mac protocol, opens a new library, files a note, lists and finds it, and reads Today. Promotion runs this on the final staged copy too and rechecks both executables before exchange [F-new-bundle-check]. Any failure blocks the build or promotion. No launch of the app window is discarded.

The exchange rehearsal used those bundles and a temporary Applications folder. It supplied test responses for GitHub, the build and whether Ore was running. It used real signature checks, copies, receipts and the Swift file exchange. With Ore reported running, neither app changed. Interrupting right after the exchange left the original and the receipt in place. Changing the receipt made rollback refuse. Restoring it allowed a rollback. A second promotion and rollback restored both original executable hashes and removed the receipt. This tests recovery independently of permission to ship. Nothing was installed or deployed.

### Checking the final Mac image

A local replay of the previous GitHub signing command succeeded at strict verification but failed to list a source. Bun reported `bun:ffi requires the JIT` [F-new-dmg-signed-helper]. The [Tauri signing loop](https://github.com/tauri-apps/tauri/blob/dev/crates/tauri-bundler/src/bundle/macos/sign.rs) passes one entitlements file to every target. Both the app and helper now use the hardened runtime. Only the helper requests Apple's [JIT entitlement](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.cs.allow-jit). The signed helper passed the new check in 1,247 ms and the release WebKit walk passed.

The initial image ran out of space inside its temporary volume [F-new-dmg-size]. After including filesystem space, the 69 MB read-only image mounted, its two executable files matched the build byte for byte and its helper passed all six operations in 1,256 ms. The app on disk stayed closed. A second isolated installer rehearsal checked the staged helper in 1,007–1,102 ms, rejected a changed receipt and recovered both originals after interruption and another exchange.

Release signing keeps the existing six Apple settings. A partial configuration fails the job [F-new-partial-signing]. The release workflow uses a [temporary signing keychain](https://github.com/Apple-Actions/import-codesign-certs/tree/288b8ec97b82c66b6f2a6baaf7acc8dfbcbe331c) for a configured developer release and follows Apple's [distribution instructions](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution) for signing and notarizing the final image. Only local signing and simulated settings were tested here. No certificate, remote notary, tag or public release was used.

The packaged main executable now has to find the disposable skill through the real helper bridge before installation. The earlier check accepted a signed app whose executable returned status 42 [F-new-shell-install-check]. At `32f81880` the helper and main executable checks took 1,333 and 33 ms in the locally signed bundle, then 1,139 and 31 ms in the mounted image. The first visible launch still needs its own measurement.

### What the timing jobs will accept

At `0cb84c0a` the Mac build failed when phone-only code reached the desktop bundle [F-new-preview-skill-build]. The [ordinary](https://github.com/tyteachestech/ore/actions/runs/49834134711/job/153549829691) and [stress](https://github.com/tyteachestech/ore/actions/runs/49834134711/job/153549829150) jobs called this a slow result and spent another 17 minutes trying to measure the missing app. Both builds passed after moving the phone import back behind the device check. The jobs now end on a build or interaction failure. A completed timing over the existing limit still gets the existing second measurement [F-new-speed-unbuilt].

Tests exercised the two job scripts with a failing build, a terminated process, a timing miss and both second-pass outcomes. Running the real benchmark with a missing, empty or incomplete comparison failed. Artificially low limits produced a timing miss. At `291263d1` all ordinary checks passed. The median times were 227 ms for Home, 179 ms for Learning, 157 ms for a short article and 391 ms for Review. This is Chromium with the packaged CLI. All 31 stress measurements also passed locally. Scrolling All sources took 175 ms. The iPhone build showed the first exercise with 3,000 due in 745 ms.

### Where timing Review begins

On Linux WebKit, the stress check could see no opening message at 108 ms because the phone screen had yet to mount. It appeared at 134 ms. The clock for Review started at 674 ms, 50 ms before Start review was usable [F-new-stress-early-clock]. The stress job now requires an actionable Home button for launch and again after returning from the book. It still measures both taps and the wait for the first question. The budgets and the allowance for [F931] are unchanged.

I delayed mounting the same built phone screen by 1,250 ms after navigation in a two-CPU Linux container. With the old check, the Review clock started at 361 and 347 ms. With the new one it started at 2,314 and 2,276 ms, after Home became usable at 1,911 and 1,869 ms respectively. From first touch to question those four samples were 729, 721, 724 and 757 ms. The first interaction in the new browser took 2,122 ms from first touch. For 1,499 ms between frames the picker had yet to arrive at its final position. The clock fix leaves that separate delay visible. On the Mac, using the compiled CLI and WebKit, both rounds completed and all 31 stress comparisons passed. Opening the phone build took 1,033 ms and starting Review took 729 ms.

### Selecting work during launch

The phone now uses the saved document stamps to check newly changed or saved URLs before showing Feed. One unavailable article held up the preview when the comparison ran for a full second. Feed uses any completed batch from the launch scan. Two readers check the remaining changes for up to 150 ms in total, leaving time to display the posts inside 500 ms. Each reader moves on after 15 ms and can leave at most ten slow requests outstanding. Repeat visits share that work. Tests held two and six files in one batch and a whole 400-file batch beside a completed one [F-new-feed-stalled-pair, F-new-feed-ready-batch, F-new-feed-preview-repeat]. A post can remain visible if its URL is unreadable or has yet to be checked when time runs out [F-new-phone-preview-slow-url]. The full read still reconciles the list.

Two consecutive changes to the visible skills on iPhone survived the completed read and a check of the saved file. The Mac retained both review choices after Skills failed. Partial results for techniques stayed visible alongside a retry. In Search, retrying by keyboard or touch brought back the passage and cleared the warning even with the inbox still loading. On Mac WebKit the keyboard test caught the enclosing dialog taking Tab back from Try again. The fixed journey also checks that focus returns after recovery.

## Checking the smaller screens

Reader now delegates document reads and wake recovery to `reader-source.ts`. Review delegates first attempts, checks in flight and rating suggestions to `review-checks.ts`. These modules do not write ratings. The session and the scheduler still take the learner’s choice. [Import Undo and Redo](2026-12-15-import-undo.md) cover the shared import paths.

In a fault experiment, each test process loaded one modified module. The unchanged tests in `reader-source.test.ts` and `review-checks.test.ts` rejected each fault. The unmodified modules passed.

| Boundary | Faults caught | What stays in the browser |
| --- | ---: | --- |
| Reader | 5 | A stale filing overwrote a newer one, a changed body reused old ranges, a later success left an error, an obsolete read landed, or a draft overwrote a changed note. The browser still checks the visible picker, keyboard focus on an error and reopening on return. |
| Review | 7 | Attempts crossed exercises, stale checks cleared a new wait, moving on left the wait active, different key points accepted old marks or a wrong count, or a retry or hint suggested Good. The browser still checks Later, the rating bar, selection and actual grade requests. |

A thirteenth fault turned an unavailable wording check into a miss. Two browser journeys and the headless test all failed. The existing retry journey now uses an explicit timeout and checks the actual text and keyboard focus. A headless test checks the unchanged second answer and the absence of a suggestion [F1106]. This retires the separate failed-wording journey. The cross-exercise regression still runs in the browser because it verifies that Later starts a fresh check on the next exercise.

### Reaching an exercise during a slow check-in

The optional check-in used to start one `tries` process per selected skill. A selection with No skill caused every plan to be ignored [F-new-review-multiple-checks]. One request now filters the active plans before deduplicating sources shared across skills. On a cold iPhone 18 Pro Simulator launch with 10,000 exercises, selecting AI and Learning showed the older plan. Not yet opened the first exercise without adding a use. The next session went straight to that exercise.

While a plan read was held, Review showed a blank page [F-new-review-blank-check]. The status now appears while waiting. Skip check-in lets the learner start the exercises if the wait continues. It does not mark the plan as asked. A fresh queue is read only when Review starts. Closing the prompt or following a command from the Mac palette keeps a late answer off screen [F-new-review-leave-check]. WebKit checks covered the Mac window and the 390-point touch screen at 2× and 4×, plus the button at increased text size [F-new-review-check-layout].

### Home and Review while another book’s notes are busy

One unavailable note could stop all three scheduling commands [F-new-review-unrelated-search]. Home checks the sources for their importance, exercise files, reviews and settings. It no longer walks each source's highlight log, notes and drawings to prepare search. The first full read still refreshes those entries, including after a source or a skill changes name. A missing review or exercise still stops the queue.

On the temporary library of 10,000 exercises, two compiled Mac commands ran in alternating order 16 times apiece after preflight. Median `today` fell from 172 to 149 ms. The session’s queue and progress fell from 156 to 132 ms. The faster command finished first in all 32 comparisons. At two fixed clocks the full results matched, including the order of all 9,544 and 9,548 exercises due. These command times leave out window creation, rendering and the first visit to a new binary.

I planted four faults in a disposable checkout. The tests detected a quick quiz miss arriving during startup, stale search results after a book or skill changed title, and the result left behind for a deleted book. The race test now places the arriving file at the database open shared by both scans.
