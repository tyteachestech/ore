# Finder — a week of finding things

Used the supplied release Mac and iPhone pages over **December 1–7, 2026**, moving each page forward with `setSystemTime` before reloads. Covered title/text/annotation/diagram search; two real Ask attempts; All sources kind/author filters, order and To read/Done; Find in an original 40-chapter EPUB and a real video transcript; notes, source/skill links and backlinks; Collected jumps, internal chapter links, way-back, and Mac Back/Forward; and Mac Feed Later, keeping a post, dismissing and Undo. **One confirmed new S2 finding**, on the phone's return from a linked skill. These were compressed lookup visits, with one brief Again rating per device per day, not seven full 10-minute study sessions. Phone Days 2–7 used subsecond review probes; they verify storage/counting, not realistic learning or queue balance. Skipped native app/keyboard/lifecycle/sync, full-goal/bonus laps, missed days and new-exercise-limit exhaustion. No AI citation arrived before either Ask was stopped; citation jumps remain unverified. The supplied browser could not play the YouTube embed or fetch the phone feed, so those paths are not certified. No product files or shared services were changed. [Friction log](log.md) · [raw measurements](timings.jsonl).

## Findings

### 1. Following a skill link drops the route back to the source note

**S2 · iPhone · 2/2**, with the second reproduction after reloading the same phone page. Earlier Day 4 use also exposed the skill landing, but is not counted as a separate full return reproduction.

1. From a fresh phone page at the assigned URL, import [the original test EPUB](inputs/field-guide.epub) with Add a source → Choose a file or photo. Open **Finder Field Guide to Learning** from Continue reading. An existing source works for the same flow.
2. Tap **+ Note**. Write a sentence, then type `[[Learning` and choose **Learning — Skill note**. Hide the keyboard and leave the note saved.
3. Tap the **Learning** link in the source note. The skill's main page opens.
4. Tap its top-left back arrow (accessible name **Today**). Try to continue the source note you just left.
5. Reopen the book, tap **Note**, and repeat after a page reload.

**Happened:** the arrow returns to Today, and the source note is no longer open. Getting back to it needs **two extra taps**: the book tile, then Note. The return route is discarded when the link opens the skill; this also interrupts a chain of related notes. The writing itself remains intact in IndexedDB.

**Expected:** a link followed from a note preserves that note as its return destination, including its open note pane. The opposite direction, skill note → source → Back, already does this and passed on Day 5.

**Evidence:** [starting source note](phone-d7-source-link-start.png), [skill destination](phone-d7-skill-link-destination.png), [returned to Today](phone-d7-lost-return.png), [second skill destination](phone-d7-skill-link-repeat.png), [second return to Today](phone-d7-lost-return-repeat.png). The arrows are visual icons; “Today” is their accessible label. [Saved phone notes and review records](phone-verification.json) confirm both links and unchanged note text.

**Suspected cause:** `apps/desktop/src/phone/PhoneApp.tsx:905–921`, particularly the skill branch at line 915: it clears both return references and `openId`, unlike the item branch that records the source note. The comment above it says Back should come back to the source note, but this branch has no such destination.

**Suggested fix:** retain the source ID, note pane and reading/note position as the return destination when following a skill link, and restore them from that skill's back action. Guard source note → skill → Back, as well as a longer chain through another source.

This is adjacent to **F1001**, which covered the opposite direction; that fixed journey passed here. It is not a claim that F1001 or F1100 recurred.

## UX misses

- **“Skill note” links land on the skill page.** On the phone, the picker describes Learning as a Skill note, but the resulting link opens its main page, with **Your note** one more tap away. Seen on Days 4 and 7. Expected the named note. Either open that note or label the picker target **Skill**. This is separate from preserving the return destination in finding 1; the same screenshots show the landing.
- **Known: Ask's ten-second estimate survives a three-minute wait.** Day 3's saved-note question was still pending at 59.574 s and stopped at **185.903 s**. Day 6's question about the saved query-planner reminder was still pending at 152.428 s and stopped at **180.535 s**. Both displayed a reading status and offered Stop; neither produced an answer or citation. Expected the estimate to acknowledge an unusually long wait and point back to direct search. Suggested copy: “Taking longer than usual. You can keep reading or stop this reply.” Already recorded in [round 8 offline](../../docs/reviews/2026-12-01-real-use-8/offline/report.md); **not a new bug**. [Day 3 wait](d3-ask-3min.png) · [Day 6 estimate](d6-ask-long-estimate.png). These were real AI requests, without injected delay.
- **Known: source order needs interpretation.** The list's order is not explained on the screen; earlier searcher rounds already raised this. I used explicit filters and Search rather than reporting it again. No missing or incorrectly filtered source was confirmed.

## Known rows seen again

**No fixed row was confirmed to recur.** F1001's skill-note return, F1100's phone skill backlinks, F1018's diagram-text search, and F739's moved-day timestamps held on the exercised routes. The supplied excluded rows were not refiled.

The initial Mac Chapter 40 attempt timed out, and a fresh, immediate post-open attempt stayed at Chapter 1. However, two settled Find → link attempts reached paragraph 40-01 with Find still open; the phone passed twice. **This does not meet the repeatability requirement and is not a finding.** The original log's premature pass statement is explicitly corrected. No claim of missing imported text: both devices' saved books contain all 40 headings and the first and final markers. [Mac success](mac-d7-chapter40-pass.png) · [phone success](phone-d7-chapter40.png).

## Saved records and daily counts

Mac records were read from the assigned scratch library's `reviews/` and `sessions/`. Phone writes live in the page's `ore-phone` IndexedDB `files` store, not the on-disk seed, so those records were read there. [Mac content verification](mac-verification.json) and [phone verification](phone-verification.json) retain only relevant notes, metadata and summaries, not library dumps.

- Each device saved **one Again rating on each of the seven dates**. All fourteen next-due values were the following date at the recorded rating time. No reversed day or date mismatch was found.
- Every Mac session receipt recorded **1 reviewed / 0 kept**. The phone had one one-review receipt plus an empty start/end pair per visit; no duplicate rating or extra review credit resulted. The visible endings showed one missed exercise and under a minute.
- Saved review credit on all days was below a minute, matching the short end screens. Reading, importing and Ask outside Review did not inflate those minutes. `packages/core/src/study.ts:142–145` sums each review's `elapsed_ms`, capped at three minutes; `Lap.tsx` draws from that total. These probes did not test the cap or a bonus lap.
- The imported EPUB contains 40 headings and all 1,000 numbered observations on Mac; the phone verification confirms 40 headings and both endpoint markers. Its Chapter 40 link was preserved.
- Mac's book note retains both Ore links and its diagram; the diagram file exists. Both authored Key point notes remained saved and searchable. The kept SQLite Feed article retains its title, author, date and annotation. Phone's copper-compass note and reciprocal skill link remained saved through Day 7.

## What passed

- Mac ⌘K title lookup opened the intended source; source-note and Key point matches opened their distinct targets.
- Find reached numbered passages far apart in the long book; the way-back chip returned to the trip's origin.
- Collected opened the saved book Key point at observation 20-12; reopening retained observation 35-05.
- Find found both “emotional” occurrences in the real video's saved transcript; playback itself was unavailable.
- Mac source↔skill and source↔source notes saved valid links and displayed usable backlinks.
- Mac Back/Forward returned between the exercised book/video routes; filtered-list Back retained the chosen filters.
- Mac Book kind and combined Julia Evans + Article filters matched the applicable sources across To read and Done.
- Phone Book kind listed 19 sources after import: the seed's 18 plus the new EPUB, grouped into To read and Done.
- Mac Feed Read later survived two day changes; highlighting kept the article; its annotation was found by global search.
- Mac Feed Mark read removed a post and Undo restored it.
- Injected Mac search failure displayed the command error distinctly from an empty result; editing the query after recovery worked.
- A three-node note diagram saved, reopened, and was found by its text the following day.
- Phone title Search, passage Find, saved-note search and source/skill backlinks worked; skill note → source → Back restored the open note.
- Phone failed Follow displayed a connection error and retained the URL instead of claiming success.

## Where the minutes went

Review values below are **recorded credit**, not pure thinking time. Reading was not continuously timed; inventing seven study durations would be misleading. Waiting totals count retained action-to-endpoint measurements, excluding the Day 6 intermediate Ask observation because it overlaps the final wait. They include short actions and animation/DOM endpoints, so they are not all wasted time. Adding and waiting overlap; do not add the columns together.

| Day | Review credit Mac / phone | Reading (duration unmetered) | Adding | Instrumented waits, seconds | Lost / friction |
| --- | --- | --- | --- | --- | --- |
| 1 · Dec 1 | 0.291 / 0.101 min (17,452 / 6,077 ms) | Title lookup, Book filter, imported book; phone chapter link/way-back | EPUB 0.853 s Mac; phone duration unmetered | 4.245 | No confirmed lost time |
| 2 · Dec 2 | 0.135 / 0.007 min (8,115 / 434 ms) | Book Find, Key point, Collected, resume; phone Find and note | Key point and phone note; unmetered | 2.223 | No confirmed lost time |
| 3 · Dec 3 | 0.179 / 0.007 min (10,726 / 432 ms) | Linked notes, Ask, video transcript, Feed Later; phone note search/filter | Video usable by 7.732 s; Follow sheet 0.815 s; notes unmetered | 189.507 | Ask stopped unanswered at 3.098 min |
| 4 · Dec 4 | 0.284 / 0.007 min (17,029 / 442 ms) | Transcript Next, annotation search, history; phone source→skill/backlink | Phone note link; unmetered | 1.875 | One extra tap to reach skill note |
| 5 · Dec 5 | 0.170 / 0.008 min (10,207 / 461 ms) | Later article, Key point, search, Mark read/Undo; phone skill-note return | Feed keep/annotation; unmetered | 4.069 | No confirmed lost time |
| 6 · Dec 6 | 0.079 / 0.007 min (4,737 / 443 ms) | Combined filters, Ask, note links and diagram; phone Follow error | Diagram and links; unmetered | 182.998 | Ask stopped unanswered at 3.009 min |
| 7 · Dec 7 | 0.098 / 0.007 min (5,884 / 437 ms) | Saved diagram and chapter links; phone repeated skill-link return loss | None | 2.444 | 2 extra return taps per reproduction, twice; unsuccessful early Mac link attempt not counted as confirmed bug |

The video completion observation (7.732 s) was retained in the log, not the timing helper, and is **additional to** Day 3's instrumented-wait total. Phone Follow ended in an error during the 15-second wait-for-success window; no precise press-to-error latency was retained.

## Felt slow

Slowest first. Measurements use `performance.now()` around the action in the Node driver. **An endpoint becoming visible in the DOM is not always the same as an animation finishing or a screen accepting input.** In particular, phone launch/reload markers can precede restored screens, and phone note-result/reader markers can precede the slide animation. The 58 ms Mac video-title measurement stops at the title, not a usable player. These are labeled below; do not read them as complete interactive performance guarantees. First visual acknowledgement was not sampled continuously, so this run does not establish a silent one-second wait or a 100 ms feedback violation. Ask displayed its pending status. Wrong selectors, attempts to tap a covered underlying screen, waiting for automatic navigation after a file import, and terminal input limits were harness errors, not product latency findings.

The two unanswered Ask requests cost **366.438 seconds combined**, although other reading was possible while they ran. A 152.428 s observation is nested in the second wait and not added again. The 59.574 s Day 3 observation is similarly nested. The unsuccessful immediate Mac chapter-link wait exceeded five seconds, but settled repetitions passed; that diagnostic is not a confirmed slow navigation.

| Day | Action / observed endpoint | ms | Qualification |
| --- | --- | ---: | --- |
| 3 · Mac | Ask cedar lantern stopped without answer | 185,903 | Unanswered request stopped; pending UI visible |
| 6 · Mac | Second Ask stopped without answer | 180,535 | Unanswered request stopped; pending UI visible |
| 6 · Mac | Second Ask still pending observation | 152,428 | Nested observation, not an additional wait |
| 3 · Mac | First Ask still pending observation | 59,574 | Nested observation, not an additional wait |
| 3 · Mac | Real video import completion observed | 7,732 | Completion observed by this time; log measurement |
| 5 · Mac | D5 open Later SQLite | 1,806 |  |
| 3 · Mac | D3 review question | 1,382 |  |
| 5 · Mac | D5 review question | 1,382 |  |
| 6 · Mac | D6 review question | 1,382 |  |
| 1 · Mac | D1 Review question | 1,342 |  |
| 1 · iPhone | Phone D1 launch ready | 1,134 | Initial ready marker; full restored-screen readiness not measured |
| 2 · Mac | D2 review question | 879 |  |
| 4 · Mac | D4 review question | 878 |  |
| 7 · Mac | D7 review question | 876 |  |
| 1 · Mac | D1 add field guide readable | 853 |  |
| 3 · Mac | D3 follow Julia Evans | 815 | Follow sheet closed; full post loading may continue |
| 3 · iPhone | Phone D3 review ready | 475 |  |
| 4 · iPhone | Phone D4 review ready | 466 |  |
| 6 · iPhone | Phone D6 review ready | 459 |  |
| 7 · iPhone | Phone D7 review ready | 459 |  |
| 5 · iPhone | Phone D5 review ready | 455 |  |
| 2 · Mac | D2 reload ready | 366 | Initial ready marker; full restored-screen readiness not measured |
| 6 · Mac | D6 save Again | 331 |  |
| 4 · Mac | D4 save Again | 329 |  |
| 3 · Mac | D3 search source-note landing | 326 |  |
| 1 · Mac | D1 rate Again | 312 |  |
| 2 · Mac | D2 resume field guide | 262 |  |
| 6 · iPhone | Phone D6 reload | 241 | Initial ready marker; full restored-screen readiness not measured |
| 2 · Mac | D2 save Again | 229 |  |
| 7 · Mac | D7 save Again | 229 |  |
| 3 · Mac | D3 save Again | 226 |  |
| 5 · Mac | D5 save Again | 225 |  |
| 7 · Mac | D7 Find The final synthesis | 222 |  |
| 2 · iPhone | Phone D2 reload | 219 | Initial ready marker; full restored-screen readiness not measured |
| 7 · iPhone | Phone D7 reload | 218 | Initial ready marker; full restored-screen readiness not measured |
| 7 · Mac | D7 Find The final synthesis | 217 |  |
| 3 · iPhone | Phone D3 reload | 201 | Initial ready marker; full restored-screen readiness not measured |
| 5 · iPhone | Phone D5 reload | 201 | Initial ready marker; full restored-screen readiness not measured |
| 1 · iPhone | Phone open imported book | 194 | DOM visible; slide animation may still be running |
| 4 · iPhone | Phone D4 reload | 181 | Initial ready marker; full restored-screen readiness not measured |
| 1 · iPhone | Phone D1 review ready | 151 |  |
| 3 · iPhone | Phone D3 search result to saved note | 147 | DOM visible; slide animation may still be running |
| 1 · Mac | D1 Start review | 67 |  |
| 7 · Mac | Mac D7 settled chapter link to passage | 67 |  |
| 2 · Mac | D2 Collected jump20 | 60 |  |
| 1 · Mac | D1 open video title result | 58 | Title visible only |
| 7 · iPhone | Phone D7 internal chapter link to passage | 53 |  |
| 2 · Mac | D2 way-back from Find | 52 |  |
| 6 · Mac | D6 search diagram text landing | 50 |  |
| 1 · Mac | D1 book filter Done tab | 47 |  |
| 2 · iPhone | D2 Find Field observation 20-12. | 44 | Nested observation, not an additional wait |
| 2 · Mac | D2 Find Field observation 03-03 | 42 | Nested observation, not an additional wait |
| 7 · Mac | D7 Find The final synthesis | 42 |  |
| 1 · Mac | D1 open command search | 37 |  |
| 7 · iPhone | D7 Find The final synthesis | 35 |  |
| 3 · Mac | D3 Find emotional | 32 |  |
| 1 · iPhone | D1 Find The final synthesis | 29 |  |
| 7 · Mac | D7 Find The final synthesis | 26 |  |
| 2 · Mac | D2 Find Field observation 35-05 | 25 | Nested observation, not an additional wait |
| 2 · iPhone | Phone search book title | 24 |  |
| 1 · Mac | D1 search spaced repetition | 21 |  |
| 2 · Mac | D2 Find Field observation 20-12 | 21 | Nested observation, not an additional wait |
| 4 · Mac | D4 Find emotional | 21 |  |

## Test boundaries and artifacts

One browser context at a time, one page during each journey; both owned contexts were closed. The supplied WebKit server, app servers, live library and installed app were untouched. All scripts/reports/screenshots are in `codex-out/finder/`; source imports were made through the app. Findings were not added to the repository registry because this run explicitly requested findings only. No implementation or tests were changed.

The runner is a bounded interactive CommonJS driver, not a background watcher. The original EPUB generator is [make-input.py](make-input.py). Targeted audits are `d1-audit.json` through `d7-audit.json` and their `phone-` counterparts. Some early screenshots capture transitions and are not offered as evidence of clipping; the finding's linked screenshots were taken after settling.
