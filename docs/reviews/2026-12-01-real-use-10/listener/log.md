# Listener friction log — December 1–4, 2026

Compressed daily visits; measured durations are real elapsed time, while calendar days were simulated. Passes are retained where they resolve a suspected problem.

- Day 1 · 6 Read · Seed Play responded in 35 ms; 00:30 sought and played. Reopen after reload retained 0:30 and 1.5x. Couldn’t write prequestions offers Try again.
- Day 1 · 6 Read · YouTube imported in 4829 ms with chapters/timestamps, but native player relay is absent: explicit could not start message. Video playback remains a harness limit.
- Day 1 · Capture · Podcast import took 53693 ms before reader opened; watched adding progress, no blank state established.
- Day 1 · 6 Read · Phone seed recording: Play action completed in 379 ms including tap overhead; timestamp 00:30 played and paused at 0:30. Set 1.5x.
- Day 1 · 6 Read · Finish two audio questions: first key-point AI command took 20780 ms, checking 7394 ms (bridge performance log; UI total invalid due wrong Next selector). Second complete check 7861 ms with visible checking feedback. Transcript says Chasing practice across general names under Spacing chapter; possible speech-recognition quality limit, not yet verified acoustically.
- Day 2 · 2 Open · Day 2: audiobook resumed at 0:14 in second part, podcast at 1:51, both 1.5x; initial metadata still loading, then controls became available. Home reset to 0 minutes.
- Day 2 · 3 Review · Check with an answer but no confidence did not grade; only How sure are you changed color. Needed to inspect code to learn choosing confidence continues the pending check. Once chosen, reveal took 324 ms; real grade command 13691 ms. Open in source took 240 ms and correctly placed audio at 0:00; chose Good despite AI Easy.
- Day 2 · 6 Read · Phone Find gap found 1/1 in 29 ms; existing timed highlight changed to a Key point and its note saved. Play from here tapped from highlight, then reload retained position/speed. Selection used mouse-drag proxy; taps used touchscreen.
- Day 2 · 6 Read · Podcast Collected reopened my note; right-click Play from here sought 8:54 (252 ms) and played the marked passage. No missing source-link regression. Phone audio file queued with This one comes in through your Mac; YouTube title imported, podcast network path still separate from Mac.
- Day 3 · 3 Review · Podcast Explain grade completed in 12715 ms. Source verification opened saved highlight at 8:54 and played there; chose Hard.
- Day 3 · 6 Read · Multipart book reopened at 0:14, bar seeks advanced within second file, play/pause then reopening after reload retained 0:17. Reload opens Home on Mac; Continue reading returns to saved player.
- Day 3 · 5 Close · Phone Fact check answered in 46 ms and Good saved. Ending showed 1 memory kept and +9 days. Finish of recording clearly says AI runs on Mac and saved recall; previous timestamp note was present and revised through Collected.
- Day 4 · 3 Review · Repeated the confidence detour: Check left the typed answer in place and changed How sure are you to orange; no text explained the required next choice (2/2 across Days 2 and 4). A brief Choose how sure you are to check would remove the guess.
- Day 4 · 3 Review · Day 4 audio exercise linked its second passage at 0:04 correctly. Grading 13207 ms; changed a missed key-point mark and chose Good despite AI Hard; end showed 1 kept, +2 days.
- Day 4 · 6 Read · Injected one timed-note save failure: message said the note is kept and to reopen the highlight. Removed hook, reloaded and reopened source; revised note appeared in Collected. Body text also contained an earlier success announcement; the subsequent visual check below established that it was hidden.
- Day 4 · 6 Read · Timed-note failure recovery repeated 2/2. Fresh failed save showed only the red failure toast; Highlight note saved in body text was a hidden announcement, not a visible contradictory toast. F616 did not recur. Drafts recovered after reload in both attempts.
- Day 4 · 6 Read · Phone Day 4: finished recording retained the revised Day 3 note and 1.5x playback; Play from here again sought 0:30. Same practice book imported as text. YouTube shows transcript owed to Mac and relay failure; no phone audio/book sync exists in this isolated browser seed.
- Day 4 · 6 Read · At the end of the two-part audiobook, playback stopped and Finish appeared, but bar still said 0:22 / 0:24 with an unfilled tail. Checking whether this repeats before reporting.
- Day 4 · 6 Read · Confirmed audiobook replay fault 2/2: after the final part ends, Play restarts part 2. First attempt showed 0:12; the fresh-page repeat showed 0:00 while directly observed audiobook-02.mp3 played at local 0.835 seconds. Completion clock also disagreed with 0:24 total (0:22 first run; 0:00 fresh run). No missing audio bytes established.
- Day 4 · Cleanup · Review and media probes finished; failure hooks cleared. Last-part replay reproduced by ordinary UI first, then fresh page with Audio observation only. Correct second result: UI stayed 0:00 while audiobook-02.mp3 played, so file identity—not the counter—confirms repeat.
- Day 4 · 6 Read · Bounded standalone desktop reproduction: end/replay counters 0:22→0:12 on run 1 and 0:00→0:00 on run 2. First confirms the replay offset without mobile emulation; second confirms inconsistent completion display but cannot independently identify the playing file. No successful whole-book replay observed in these probes.
- Day 4 · 5 Close / audit · All 18 captured Day 2–4 today.active_ms responses matched the ratings saved by that point. Each Mac day recorded one rating; end receipts recorded 0, 1, 1, 1 kept. Phone recorded one Day 3 rating and 1 kept. Both retained audiobook files exactly match their input bytes.
- Run limits · Day 1 · Setting the phone page's clock also changed the Mac page's clock in their shared context, briefly resetting it within Day 1. This produced a recall timestamp before its import timestamp. This is a harness mistake, not a product finding. Later days advanced the context only once; no date/scheduling defect inferred from that reset.
- Run limits · All days · Navigation timings stop at reload completion, not full readiness. Phone tap duration includes automation overhead; no >100 ms lack of feedback was established from that alone. No blank wait >1 s was confirmed. The invalid Find measurement and selector timeouts are excluded.

## Measurement ledger additions

Each line below records a measured action not fully quantified above; these are not additional bugs.
- Day 1 · 2 Open · Start review to chooser: 66 ms.
- Day 1 · Capture · Import chaptered.mp3 to reader: 1306 ms.
- Day 1 · Capture · Import practice book: 812 ms.
- Day 1 · 6 Read · Attach two audiobook parts: 1319 ms.
- Day 2 · 2 Open · Reload navigation completion: 110 ms.
- Day 2 · Capture · Phone YouTube queued: 427 ms.
- Day 2 · 6 Read · Phone highlight Play from here: 56 ms.
- Day 3 · 2 Open · Reload navigation completion: 95 ms.
- Day 4 · 2 Open · Reload navigation completion: 89 ms.
- Day 4 · 3 Review · Check before confidence returns with orange prompt: 32 ms.
- Day 4 · 6 Read · Video transcript Find frustration: 33 ms.
