# Bookworm: five reading visits, November 30–December 4

## Coverage and limits

Used the supplied release pages in remotely connected WebKit, Mac at 1280×800 and phone at 390×844 with touch, screenshots at 2×. On each device, progressed through five dated reading visits with reopening, scrolling, highlights, adjacent notes, outline jumps and Find; also exercised folded chapter notes, Back to where you were, library search, source-note failure recovery, the tutor context chips, and Mac single-file/multipart audiobook playback, speed, remove/undo and wrong-text refusal. Read the requested agreements, daily-session design, findings including F930–F979, prior runs 7 and 8, and audiobook design before the relevant journeys. The supplied 238-source seed contained no long book (largest doc.md: 4,350 bytes), so imported an original 48-chapter, approximately 710 KB synthetic book with 48 bidirectional notes through each app. Its repeated prose makes it useful for drawing/navigation checks but weak evidence for audiobook matching. Audio playback used a three-chapter companion after the long version was refused. Skipped Feed, native iPhone keyboard/sync/audio, large 6 MB stress books, full daily review goals/bonus laps and AI-quality judgment. Mac clock and AI setup failures prevented a valid five-day scheduling/enrichment test. These are five reading visits, not five complete 10–60-minute daily sessions.

## Findings, most severe first

**No new product finding met the twice-reproduced threshold.** No confirmed data loss, crash or broken reading loop. The main recurring reading cost fits already-open F956. The run also uncovered material setup blockers, described separately below; they must be resolved before treating this as a pass for days moving or real AI.

## Known rows and repeated friction

### F956 remains observable: highlighting before the long book is ready

**S2 · Mac and iPhone · existing open issue, not a new regression.**

1. From a fresh page, import `harbour-fieldbook.epub` if absent, then open “Harbour Fieldbook — long reading test.”
2. As soon as the first passage appears, select “A number without a reference point would be hard to compare.” On phone, jump by the outline and immediately double-tap a visible paragraph.
3. Attempt to write the highlight note. On phone, try the gesture again after drawing/scrolling settles.

Expected: the visible passage can be highlighted, or the screen clearly indicates that highlighting is temporarily unavailable. Actual: the Mac selection waited 835 ms for the popup while drawing completed. Phone immediate attempts after outline jumps selected nothing on Days 2, 3 and 4; later attempts succeeded in 108, 119 and 131 ms. **Repetition:** one directly timed Mac early-drawing case, three phone visits with the retry pattern. Phone readiness and the intentional post-scroll guard are not isolated from each other, so this is supporting evidence for the known issue, not a separately diagnosed cause. Successful highlights and notes were retained.

Evidence: `screenshots/d2-mac-chapter2.png`, `screenshots/d2-phone-highlight-attempt.png`, `screenshots/d3-phone-no-highlight-after-jump.png`, `timings.jsonl`. Relevant source: `apps/desktop/src/Reader.tsx:3323` retains early mouse selection; `:3506` requires 150 ms since scroll; `:3520` rejects touch completion before readiness. It took reading those conditions to understand the phone's no-op. No fixed row was confirmed to have regressed. F930/F948/F952/F968 behavior was exercised within this smaller synthetic-book scope; none was independently shown to recur.

## Setup blockers and unresolved observations

### The supplied Mac bridge did not move its CLI date

This has the **test-blocking effect** described in F739, but is not evidence that the fixed implementation regressed. Twice verified in request payloads and canonical review records:

| Submitted visit | Page clock in request | Saved rating time | Saved due date |
| --- | --- | --- | --- |
| Day 1 | Nov 30, 16:01:48.388Z | Nov 30, 15:06:53.068Z | Dec 12, 15:06:53.068Z |
| Day 3 | Dec 2, 16:00:20.689Z | Nov 30, 15:23:39.317Z | Jan 15, 15:23:39.317Z |

Reproduce from the supplied Mac page: setSystemTime to the next local morning, reload, answer/rate an exercise, then compare its request `now` with the saved review `ts`. Do not install/freeze the clock. All later Mac highlight timestamps also remained November 30. `apps/desktop/scripts/mock/bridge.ts:43` gates propagation behind `ORE_BRIDGE_PAGE_CLOCK`. The observed responses match propagation being disabled; the server environment was not directly inspected. Asked the runner to enable it, but received no resolution during the run. Did not restart the supplied server. Phone IndexedDB timestamps did advance on all five dates.

Evidence: `requests.jsonl`, `final-files.json`, `verification.json`, `screenshots/d5-home-final.png`. Due dates above are verified saved results, **not endorsed as correct for the intended simulated days**. New-exercise reset, missed-day behavior and day-specific queue correctness remain unverified.

### The supplied Mac page did not deliver real AI

Both imported sources returned `enrich: "skipped"`. On Day 5, open the long book, select a passage, open the tutor and press Explain this simply: the bridge returned JSON `null`; the UI showed “Couldn’t answer that: got an unexpected reply.” Retry returned the same result (47 ms then 118 ms). Prequestions also failed. The source and Selected chips were visible; context content and answer quality could not be judged.

Evidence: `screenshots/d5-tutor-context.png`, `screenshots/d5-tutor-error-repeat.png`, `requests.jsonl`. `apps/desktop/scripts/mock/bridge.ts:48` returns `null` for AI without real-AI configuration or a canned fixture, and `:58` disables enrichment without its flag. These code paths fit the observations, but the actual environment remains unverified. This is a supplied-run limitation, not a claim about Codex answer quality or a new product defect.

### Audio substitution limits the matching conclusion

macOS `say -o` yielded zero-audio files under this sandbox, including an explicit voice attempt. Used eSpeak/ffmpeg recordings instead. The same first-three-chapter recording was refused against the highly repetitive 48-chapter book (49% heard-match, twice deliberately checked; a third attempt occurred while still in the old reader). Against the three-chapter companion, one file was accepted at 72.4% heard-match and three parts at 75.7%. This does not establish that a natural audiobook of a real long book would fail. It leaves the requested long-book-plus-audiobook combination unverified.

Rapid keyboard-seek/wait probes twice appeared stuck around 0:30. A subsequent ordinary pointer scrub/play run sampled actual Audio elements 40 times, crossed from file 1 to file 2 and advanced continuously. No repeatable playback failure established; retained the contradictory evidence rather than filing a stall. See `d4-seam-sampled.json`, `screenshots/d4-seam-sampled.png`, and the earlier `d4-audio-stall*.png` screenshots.

## Saved-data and end-screen checks

- Mac: six distinct highlights, each with its intended note, including a passage across the shut Notes row; all survive in the canonical annotation log. Source note ends with the intended Day 1, Day 3 and Day 4 paragraphs. The deliberate write failure was visible and its draft recovered; the final editor correction was done through the app.
- Phone: five distinct highlights with their daily notes, timestamps November 30 through December 4. The source note retains all five daily additions. Evidence is the final IndexedDB file snapshot, not the seed folder, because this page's writes live in IndexedDB.
- Both imported EPUB originals match the generated source files byte-for-byte. Long-book Markdown body is unchanged from Day 1 to final audit; metadata can legitimately change. All three final audiobook files match the originals byte-for-byte after two wrong-text refusals and multipart remove/undo.
- Day 1 review: Good, 35,191 ms, one kept, one rescued, +13 days in its session receipt. Day 3: Good, 19,712 ms, one kept, one rescued, AI gem cut, +30 days in its receipt. Screenshots: `d1-review-end-settled.png`, `d3-review-end.png`.
- The bridge's Today totals are 35,191 ms after the first rating and 54,903 ms after the second. Reading added no review time. `packages/core/src/study.ts:145` sums elapsed time capped at three minutes per exercise; both ratings are below the cap. `apps/desktop/src/Ring.tsx:73` floors whole minutes before the goal. The observed zero-whole-minute ring is therefore consistent with the accumulated 54.903 seconds, while attributing both ratings to November 30 is the clock blocker above. No new exercises were reviewed (`new_today: 0`); imports were not enriched.

## What passed

- Long EPUB import preserved chapter outline and normalized all 48 bidirectional notes without `epub:type`; original files retained.
- Each device could reopen the book, scroll, highlight and add a note on all five visits; successful notes persisted.
- Mac footnote hover showed its content; clicking a mark opened the folded Notes row.
- Selecting across a shut Notes row opened it and saved the cross-chapter passage.
- Leaving inside open notes and reopening kept a nearby position with the Notes row shut on both devices.
- Outline jumps, distant Reader Find and Back to where you were worked; Mac library search opened a source and Reader Find located the exact numbered passage.
- Phone source-note typing completed at about 2 ms per typed character in this host WebKit run; no recurrence of the severe typing slowdown observed here. Native keyboard behavior is not covered.
- Mac single-file audiobook played with word highlighting, 1.5× speed, outline navigation while playing, pause and free scrolling.
- Multipart audio crossed the first file boundary during a bounded, sampled playback run.
- Remove audiobook then Undo restored the player for single-file and multipart versions (329 ms and 48 ms).
- An unrelated astronomy recording was refused twice (1,536 / 1,552 ms, 7% match); the existing three files remained intact.
- Forced source-note write failure was shown; clearing the fault and retrying recovered the unsaved text.

## Where the minutes went

Review time below comes from saved rating records. Reading and authoring dwell time were **not continuously clocked**, so exact minutes cannot be reconstructed honestly. Action timings are lower bounds on time spent interacting, not a full activity budget. “Waiting” sums recorded action-completion durations other than imports/audio replacement; it includes normal transitions and successful actions, not just silent stalls. “Adding” includes only timed import/replacement endpoints. Categories exclude rejected timing probes and do not include unmeasured audio attachment or preparation time.

| Intended day | Review | Reading | Adding, measured endpoints | Waiting/other action endpoints | Lost or blocked |
| --- | --- | --- | --- | --- | --- |
| 1 | 0.587 min (1 rating) | Chapter 1, both; dwell unrecorded | 0.014 min (0.831 s) | 0.100 min (6.003 s) | Empty say output; long-book audio refused twice; duration not totaled |
| 2 | 0 ratings | Chapter 2, notes/audio; dwell unrecorded | 0.006 min (0.338 s) | 0.059 min (3.538 s) | Phone selection retry; Mac 0.835-s delayed popup |
| 3 | 0.329 min (1 rating) | Chapter 3, both; dwell unrecorded | 0.031 min (1.874 s) | 0.055 min (3.320 s) | Phone retry; injected save failure; clock mismatch |
| 4 | 0 ratings | Chapter 4, both; 12 bounded scrolls | 0.000 min (0.000 s) | 0.066 min (3.975 s) | Phone retry; inconclusive audio probes; duration not totaled |
| 5 | 0 ratings | Chapter 5, both; dwell unrecorded | 0.000 min (0.000 s) | 0.055 min (3.283 s) | Two tutor failures, 0.165 s to errors; no explanation received |

Day 4's scroll loop deliberately paused 220 ms per step, about 2.64 seconds total intentional dwell, not a measured chapter-reading duration. No total “minutes lost” is claimed. The failed automation probes (30-second wrong post-import expectation, an 8-second hidden-paragraph wait, and audio advance waits) are not learner waits and are excluded from product latency totals.

## Felt slow

All recorded action measurements, slowest first. Measured with Node `performance.now()` immediately around the UI action and its stated endpoint; this includes automation round trips and locator readiness. It is not a browser-frame latency benchmark. The slowest completed action was the long-book audio refusal at 2.295 s. No measured interval here alone establishes more than one second of **silent** UI. The two initial Mac loads are separate connections/attempts, retained rather than cherry-picked. Values below 100 ms are retained to show the comparison.

| Day | Action and endpoint | ms |
| --- | --- | ---: |
| 1 | D1 audiobook retry to refusal | 2,295 |
| 3 | D3 replace audiobook with three parts | 1,874 |
| 5 | D5 different-text audiobook refused again | 1,552 |
| 4 | D4 different-text audiobook refused | 1,536 |
| 3 | D3 source note error shown | 1,522 |
| 1 | D1 iPhone initial open | 1,101 |
| 1 | Mac initial open | 1,100 |
| 2 | D2 audio Play to advancing scrubber | 1,039 |
| 2 | D2 Mac highlight while book drawing | 835 |
| 1 | D1 import EPUB submit to reader | 831 |
| 5 | D5 iPhone book reopen at notes | 657 |
| 3 | D3 iPhone book reopen | 651 |
| 4 | D4 iPhone book reopen | 645 |
| 4 | D4 audiobook reopen at paused reading place | 623 |
| 1 | Mac initial open | 452 |
| 4 | D4 phone outline jump | 442 |
| 5 | D5 phone outline jump | 413 |
| 3 | D3 phone outline jump | 404 |
| 2 | D2 import short EPUB | 338 |
| 2 | D2 Remove audiobook Undo | 329 |
| 2 | D2 iPhone long book reopen | 323 |
| 1 | D1 iPhone reopen fully visible | 294 |
| 2 | D2 Mac long book open desktop | 261 |
| 3 | D3 Mac long book reopen at Notes | 241 |
| 1 | D1 Review first exercise | 236 |
| 2 | D2 Mac long book reopen | 236 |
| 4 | D4 Mac long book reopen | 233 |
| 2 | D2 short audiobook reopen | 232 |
| 3 | D3 rate Good to next question | 224 |
| 5 | D5 Mac long book open visible current passage | 205 |
| 4 | D4 phone highlight after book ready | 131 |
| 4 | D4 library search hit to reader | 129 |
| 3 | D3 phone highlight second try | 119 |
| 5 | D5 tutor retry to error | 118 |
| 1 | D1 phone type source note 54 chars | 112 |
| 2 | D2 phone highlight settled lantern paragraph | 108 |
| 5 | D5 phone highlight to note popup | 97 |
| 1 | D1 phone double tap word to highlight popup | 96 |
| 4 | D4 Find exact numbered passage | 80 |
| 1 | D1 Start review picker | 66 |
| 3 | D3 Mac highlight chapter3 | 62 |
| 4 | D4 Mac highlight chapter4 | 60 |
| 3 | D3 phone append 38-char source note | 59 |
| 4 | D4 phone append 38-char source note | 58 |
| 2 | D2 phone append source note | 56 |
| 5 | D5 phone append 38-char source note | 56 |
| 1 | D1 Mac select first sentence | 54 |
| 1 | D1 Check elaborative interrogation | 52 |
| 5 | D5 Mac highlight chapter5 | 50 |
| 5 | D5 Remove multipart audiobook Undo | 48 |
| 5 | D5 tutor explanation to response or error | 47 |
| 2 | D2 phone Find return chapter | 45 |
| 2 | D2 Mac highlight across shut Notes | 44 |
| 1 | D1 Find return journey | 41 |
| 1 | D1 rate Good | 40 |
| 1 | D1 iPhone Find lantern | 40 |
| 5 | D5 phone Find observation 27 | 40 |
| 3 | D3 phone Find observation 27 | 38 |
| 4 | D4 phone Find observation 27 | 38 |
| 2 | D2 Mac note mark opens folded note | 30 |
| 1 | D1 Back to where you were | 24 |

Excluded endpoint measurements (kept in raw timings):

- D1 iPhone long book open: 224 ms. DOM was present during the opening transition; use the 294-ms visible reopen.
- D2 Mac short book open: 28 ms. Heading only; use the 232-ms readable reopen.
- D4 multi-part playback advances beyond first part: 61 ms. Probe began after playback had already advanced; use the sampled seam trace.

## Evidence and execution notes

- `log.md`: friction log, including consolidated measured actions. `timings.jsonl`: raw endpoint measurements. `commands.log`: executed interaction trace. `requests.jsonl`: Mac bridge requests/responses, including simulated page time.
- `day1-files.json` through `day5-files.json`, `final-files.json`: read-only Mac library snapshots. `baseline-files.json` was captured **after** the first rating, so it is not a pre-rating baseline. `phone-final-files.json`: final browser file-store snapshot. `verification.json`: annotation/date inventory and byte checks.
- `make-book.py`, EPUBs, speech text/audio and `.cjs` scripts are all inside this tester's output folder. No library writes were made directly; imports, notes, ratings and audio changes went through the UI.
- Used no more than one active context and two pages. The phone page stayed alive across all five phone visits. A temporary touch-enabled context also hosted some Mac Day 2 audio interactions; desktop hover/fold checks were then performed in a fresh non-touch context. Later page clocks only moved forward. Phone work was completed sequentially before finishing the remaining Mac visits.
- Did not start/stop supplied servers, launch a browser, use another tester's ports/folders, modify repo source, or touch the live library/app. Closed this tester's pages/context and disconnected at the end.
- Checkout HEAD was `b725ef57188630e4549267369ddc11198e4e01c6` earlier in the run and `8ccc733d422d1141ae87ff4f0e35ba200b22ba99` at final inspection, changed externally. The served dist build's commit was not independently identified. Source pointers describe inspected code, not a verified served-build hash. Git status showed no tracked changes at completion.
