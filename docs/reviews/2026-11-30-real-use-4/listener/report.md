# Listener — four-day Mac media run

Used the supplied release Mac app in WebKit over November 30–December 3, 2026, with one main page kept across the days and two short, sequential fresh-context verification runs on Day 4. Imported a captioned YouTube video, Oxford's *The Probability Puzzle* episode, the chaptered MP3 fixture, and an authored two-chapter EPUB with that MP3 attached through **Add audiobook…**. Covered play/pause, keyboard and transcript seeks, speed, timed highlight notes, reopen/edit, next-day resume, word-follow painting, Finish, real quiz feedback and Explain grading, six saved review ratings, source links, temporary media failure, and external-network blocking. **Two S2 findings reproduced twice.** These were compressed visits, not four full 10–60-minute human sessions. YouTube playback was blocked by the supplied mock's missing player relay; no native Mac/iPhone playback, long or multipart audiobook, complete 39-minute listening pass, missed day, review-goal crossing, or new-limit saturation is claimed. Artifacts and scripts are confined to this folder; no repository source file changed.

## Findings, ordered by learner cost

### L1. Play after “Open in source” starts the old passage

**S2 · Mac · 2/2 valid trials, on Days 3 and 4; Day 4 used a fresh context.** The text points to the answer, but listening begins elsewhere. A learner must locate and click the transcript timestamp separately.

1. From a fresh supplied Mac page, open **Chaptered Audio Learning**. It was added from `packages/core/test/fixtures/intake/audio/chaptered.mp3`, highlighted at “Retrieval practice strengthens memory,” and finished on Day 2.
2. Click its **00:04** transcript timestamp, then pause. This saves a position in the Spacing chapter.
3. Choose **Source actions → Review this source**. If nothing is due, use **Practise anyway**, then **Later** to reach “When studying, why might explaining an idea with your notes closed make it easier to recall later?”
4. Answer it, or choose **No idea**. Its source quote is **“Retrieval practice strengthens memory.”**, from **00:00**.
5. Click **Open in source**, then click **Play**.

**Expected:** the cited passage is visible and the player is positioned at its corresponding moment, ready for the learner's Play press. No automatic playback is required.

**Actual:** the correct text is highlighted, but the player stays at **00:04**. Play starts the Spacing chapter. The first trial sampled playback at **4.174 s**; the fresh-context repeat sampled **4.000 s paused → 4.403 s playing**. No annotation or schedule was lost. The valid repeat is the same quoted retrieval exercise; the earlier spacing-exercise probe had no visible quote and was excluded after screenshot review.

**Evidence:** [Day 3 wrong player position](day3-audio-source-moment.png), [Day 4 quoted passage](day4-repeat-retrieval-quote.png), [Day 4 player still at 00:04](day4-repeat-retrieval-player.png), [sampled player state](source-repeat.json), [bounded reproduction script](repeat-source.cjs).

**Suspected code:** `apps/desktop/src/Review.tsx:1211` opens the source with its passage anchor. `apps/desktop/src/Reader.tsx:1648` scrolls to and paints that passage, but does not seek the player. This is separate from the normal resume behavior, which worked.

### L2. A temporary recording-load failure offers no way to retry

**S2 · Mac · 2/2 injected failures, on Days 3 and 4 with a reload between them.** A recoverable file-access failure is described as an unplayable recording. Even after access returns, the learner must leave and reopen the source to listen.

1. From a fresh supplied Mac page, open the successfully imported **The Probability Puzzle** and verify that it plays.
2. Leave the source. Temporarily abort its media-file fetch in Playwright, while allowing `/ore` and all other app requests. The test used `page.route('http://localhost:1765/file?*', …)` and aborted only a decoded URL containing `source.mp3`.
3. Reopen the episode. Wait for the error.
4. Remove the route, restoring access. Wait at least one second, inspect the player and try to resume.
5. Leave and reopen the episode again.

**Expected:** identify a load failure and offer **Try again**, or another explicit recovery step. Once the file is accessible, a retry should restore playback and the saved position.

**Actual:** **“This recording won’t play here. Its transcript is below.”** Play, skip buttons and the scrubber are disabled. There is no retry button or instruction to reopen. Removing the fault does not recover this instance. Leaving and reopening does recover it, at **2:51**; the measured reopen steps took **332 ms** and **313 ms**. The transcript and note remained usable. This is a failure-state finding, not a claim that ordinary imports naturally failed twice.

**Evidence:** [first failure](day3-podcast-player-failure.png), [access restored, error remains](day3-player-failure-access-restored.png), [next-day repeat](day4-player-failure-repeat.png), [recovered playback with external network blocked](day4-podcast-offline.png).

**Suspected code:** `apps/desktop/src/Video.tsx:374` turns every audio-element error into `-2`; `:532` offers retry only for the timeout code `-3`; `:538` displays the permanent-sounding message for other errors.

## Known rows seen come back

No confirmed recurrence of a fixed row. **F996 held:** two separate 120-second page-clock advances while reading/listening from Review did not enter the saved review clock. The second rating saved only **11,715 ms**, despite its extra 120 seconds in the reader; the first saved **131,458 ms**, below the three-minute cap, so the cap did not conceal the exclusion. **F739 held:** all six rating timestamps followed the simulated day, within 91–149 ms of the page time sent to the bridge. The Oxford episode retained **January 7, 2015**, consistent with F987's fix; its missing speaker was not refiled. F994's specific add-Undo case was not retested; removal-Undo was tested twice.

## What passed

- Live YouTube import retained title, channel, publication date, chapter headings and timed captions. Its note persisted; actual video playback remains unverified.
- The Oxford episode kept its audio and transcript; timestamp **01:50** sought to **110.595 s**, with playback active.
- K/Space paused playback; J/L and arrow seeks moved it; speed changes carried between podcast, recording and audiobook.
- The podcast reopened the following morning paused at **156 s**, with the **02:28** transcript passage in view; later visits retained **171 s**.
- Highlighting while the podcast and short recording played produced saved annotations. The recording's timestamp note was edited again on Day 4 and persisted.
- The short recording retained its title, author and both chapter headings. Its two drafted exercises were available the following day.
- The EPUB retained its book layout and outline after audiobook attachment; spoken-word highlighting advanced and an Alt-click on the second paragraph sought to about **5.075 s** and played.
- **Remove audiobook → Undo** restored the player twice. The final EPUB, retained MP3 and restored audiobook match their inputs byte for byte.
- Finish paused the playing podcast before free recall. The short audio's recall and quiz answers were saved, and the audio source reached Done.
- A saved local podcast continued playing with external HTTP(S) requests blocked; localhost remained available for this browser harness.
- Real Explain grading preserved the learner's chosen rating: on Day 3 AI suggested **4**, but the saved rating was the selected **3**.
- At **08:02** on Day 4, the missed audio exercise was correctly unavailable until its saved **08:07:18** due time. At **08:08**, it became reviewable and was rated Good.
- Leaving a playing source stopped its audio. No continuing background audio was observed after returning to Review.

## Saved days and counts

[Audit data](audit.json) was read from the assigned library, with [daily snapshots](day1-final-files.json), [Day 2](day2-final-files.json), [Day 3](day3-final-files.json), [Day 4](day4-final-files.json), and the [final snapshot](final-files.json). The final snapshot includes the last Day 4 verification session; the earlier Day 4 snapshot predates it.

| Day | Saved ratings | Review credit | Nonempty session receipts: reviews / kept | Relevant schedule check |
|---|---:|---:|---|---|
| 1 — Nov 30 | 1 | 9.235 s | 1 / 0 | Again due Dec 1 at 08:00:14 |
| 2 — Dec 1 | 1 | 0.280 s | 1 / 1 | Good moved that exercise to Dec 3 at 08:00:26 |
| 3 — Dec 2 | 2 | 143.173 s | 2 / 1 | New audio exercises due Dec 4 and Dec 3 respectively |
| 4 — Dec 3 | 2 | 17.226 s | 1 / 1, then 1 / 1 | Missed audio exercise became due at 08:07; Good moved it to Dec 5 at 08:08:09 |

- All **6** rating responses match their canonical rating and next due date. All **30** captured Today responses match the sum of ratings already saved when the request was made, capped at three minutes per rating.
- All **5 nonempty** session receipts match their recorded review counts. On the final settled Day 4 ending, **0 whole minutes**, **1 memory kept** and **+2 days** matched that session and the day's 17.226 seconds. [Screenshot](day4-end-fully-settled.png) · [screen text](day4-end-fully-settled.txt). Earlier ending screenshots caught animation, so their final on-screen numbers were not independently verified; their saved receipts were.
- The two first-time audio ratings on Day 3 match `new_today: 2`. The daily limit stayed 10 and was not saturated. Seed exercises already carried history, so seed draft labels are not treated as newly generated learning material.
- Four imports increased the source inventory from six to ten. Final source-specific exercise counts are **2 for the recording**, **1 for the YouTube source**, **0 for the unfinished podcast**, and **0 for the unfinished EPUB**. Background enrichment also affected seeded sources; a total-card increase is not attributed solely to the media imports.
- The full FSRS math was not independently replayed. Checks cover dates, persisted selections, returned next-due values, receipts and daily-time arithmetic.

## Where the minutes went

Review is the app's saved credit, not a claim about human attention. Day 3 includes time spent inspecting the form and correcting automation selectors. Reading was sampled, not continuously metered. Waiting totals below sum the valid timed UI actions; they overlap adding/reading and must not be added to those columns. Deliberate 120-second clock advances did not advance audio playback or freeze timers.

| Day | Review | Reading / listening | Adding | Measured waiting | Lost / detours |
|---|---:|---|---:|---:|---|
| 1 | 0.154 min | Sampled video text, podcast and recording; attached/read short EPUB | 0.766 min across timed imports/attachment; YouTube not precisely timed | 0.782 min | YouTube playback unavailable in harness; no product-loss duration assigned |
| 2 | 0.005 min | Resumed podcast, finished recording quiz, used book and video | None | 0.136 min, plus first feedback settled within a 13.667 s upper bound | No confirmed new defect |
| 3 | 2.386 min | Two simulated 2-minute source visits; other media samples unmetered | None | 0.021 min of completed timed actions; Explain completion not precisely timed | Wrong playback moment; one leave/reopen recovery. Manual detour duration not fully metered |
| 4 | 0.287 min | Reopened media, edited note, repeated audiobook Undo and source-link check | None | 0.165 min | Same source-link mismatch; second leave/reopen recovery |

The largest measured wait was **43.019 s** for the podcast import. Adding progress was shown. No new finding is based only on a slow completion, and no confirmed silent blank wait exceeded one second.

## Felt slow

Every valid measured action, slowest first, is in [felt-slow.md](felt-slow.md), with raw probes in [timings.jsonl](timings.jsonl). The main waits were:

| Action | Measured completion |
|---|---:|
| Podcast import → Add sheet closes | 43,019 ms |
| Day 4 due audio Explain → completed grade | 7,891 ms |
| Day 2 spacing Finish answer → completed check | 6,149 ms |
| Add audiobook → player appears | 1,350 ms |
| Import chaptered MP3 → Add sheet closes | 803 ms |
| Import EPUB → Add sheet closes | 795 ms |
| Undo audiobook removal, first / repeat | 794 / 788 ms |

The first Finish feedback was settled by **13,667 ms**, but that is an upper bound including inspection between tool calls. It is kept separate from exact completion timings. The highlighting measurement of 256 ms includes a deliberate 180 ms scroll-settle pause before the drag. Wrong selectors, the confidence-choice misunderstanding and the failed question-shaped search probe are excluded from product latency totals.

## Boundaries and cleanup

The YouTube mock returned no player relay, so the video error is a setup limit. Its transcript controls can store a timestamp without proving playback. The recording and audiobook were about ten seconds long; their matching and follow behavior does not certify a full-length audiobook. The transcript's “Chasing practice across general names” wording was awkward, but transcription accuracy was not independently scored or twice reimported, so no speech-recognition finding is claimed. No phone page was opened. YouTube reader visits completed on Days 1, 2 and 4; the Day 3 revisit was diverted by the question-shaped search probe, so that visit is incomplete. Native sound output was not independently recorded; playback checks use advancing media-element clocks, controls and painted transcript ranges.

The main journey used one context and one page. Its context was closed before each sequential fresh-context verification. Every connection/page was closed after its run; no supplied server was started or stopped. All library mutations went through the UI and real core bridge. No source code, findings registry, live library, installed app, other tester folder or port was changed. Git remained clean; no commit or push was appropriate for this findings-only run.
