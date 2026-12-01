# Listener: four days with sources that play

## Coverage

I used the Mac release page and the 390 × 844 touch iPhone page on December 1–4, 2026: one Mac review each day, reading/listening between visits, chapter and bar seeks, speed changes, saved playback positions, timed highlights and notes, Find, Finish questions, and exercises linked back to recorded passages. I added the chaptered audio fixture, a YouTube talk, Oxford's *The Probability Puzzle*, and a small original book with two audio parts. The phone covered the shared seeded recording, the same URLs and book text, queued audio, one offline Fact review, and saved notes across reloads. I read the prior rounds and known rows before testing. These were compressed daily visits, not four full 10–60 minute habits. Actual YouTube playback was blocked by the browser harness's missing native relay; phone imports could not complete a real Mac sync. I did not test a missed day, review-limit saturation, bonus laps, native simulator behavior, long audiobooks, or diagrams. All work and evidence are inside this folder; no implementation or findings-registry edits were made.

## Findings

### S2 · Mac · Playing a finished multipart audiobook restarts only its final part

The learner finishes a book and presses Play to listen again. The player silently restarts its last file, so the beginning is skipped unless the learner manually seeks to the start. The completion display also fails to represent the completed book consistently.

**Reproduce from a fresh page:**

1. Open `http://localhost:1770/` with bridge 1771 and the supplied Tauri mock. Open **Listener practice book**. For a fresh seed, import `inputs/listener-book.md`, then use the source title's actions → **Add audiobook**, selecting `inputs/01-recall.mp3` and `inputs/02-practice.mp3`. Both are byte-for-byte copies of `packages/core/test/fixtures/intake/audio/chaptered.mp3`; the two book sections intentionally repeat the corresponding text.
2. Focus the playback bar and press Home to seek to the beginning. Press Play and allow both parts to finish. Use 1x for the standalone reproduction; the original journey used 1.5x.
3. Observe **Finish** appear. The first run showed `0:22 / 0:24`; after reloading and repeating, it showed `0:00 / 0:24`. Neither is a coherent completed-book position.
4. Press Play without seeking. In the first attempt it jumps to `0:12 / 0:24`, the second file's start. In the fresh-page repeat the counter stays at `0:00`, but the native Audio element plays `audiobook-02.mp3` at local time 0.835 seconds, rather than loading the first file.

**Expected:** Play after completion restarts the entire book from its first part, and the time/bar accurately communicate completion and the subsequent playback position.

**Reproduction:** Wrong-file replay confirmed **2/2 primary checks**, one ordinary UI observation and one after reload with a wrapper that only recorded native Audio objects. No audio events or responses were mocked. A separate bounded script repeated the journey in a true desktop context: its first run also restarted at 12 seconds; its second showed the zero counter and did not record file identity, so that attempt is inconclusive for wrong-file replay. Incorrect completion counters occurred in all four attempts. The two retained audio files match the input hashes; no missing audio bytes were established.

**Evidence:** [Initial ending](d4-book-end.png), [initial replay at 12 seconds](d4-book-replay-last-part.png), [fresh-page ending](d4-book-end-repeat.png), [fresh-page replay](d4-book-replay-repeat.png), [native Audio observation](book-end-replay.json). Independent desktop evidence: [ending](repro-1-end.png), [replay](repro-1-replay.png), [results](repro-book.json), [bounded reproduction script](reproduce-book.cjs).

**Suspected cause:** `apps/desktop/src/Video.tsx:366–370` marks the last part ended but leaves that file selected. `Video.tsx:398–405` calls `play()` on that same Audio element. The completion counter also depends on `Video.tsx:322–326,372` and the word-derived timeline in `packages/core/src/audiobook.ts:149–162`; the advertised 24-second timeline differs from two files of about 10.266 seconds each. The separate zero-counter behavior needs investigation rather than being assumed to have the same cause.

**Suggested fix:** When the whole book has ended, make Play load and seek the first part before starting, with the existing pending-load behavior preserved. Reconcile the final elapsed time and bar with the book's timeline, and guard both completion and replay with a two-part WebKit test.

## UX misses

### Mac Review: Check does not explain the required confidence choice

**Where:** Days 2 and 4, an Explain exercise with an answer typed but no confidence selected. Pressing **Check** leaves the answer on screen and turns **How sure are you?** orange. The required choice is focusable, but no text explains why checking has not begun. I inspected `apps/desktop/src/Review.tsx:421–427` to learn that selecting confidence resumes the pending check.

**Expected:** The response to Check should make the next action explicit. **Suggested change:** For this state only, say “Choose how sure you are to check” beside the confidence choices. No permanent explanation is needed. Reproduced **2/2**; [Day 2](d2-check-without-confidence.png), [Day 4](d4-check-confidence-repeat.png). The Day 4 action returned in 32 ms; this was unclear feedback, not an unresponsive button. Automation's wrong-selector timeout is excluded from product waiting time.

## Known rows seen again

No confirmed recurrence is reported. The following relevant fixes held in the exercised paths:

- **F1022:** Review's **Open in source** selected the audio passage at 0:00, 0:04, and the podcast passage at 8:54, rather than the unrelated saved listening position. The YouTube half could not be checked.
- **F1040 / F1083:** Two injected timed-note save failures retained the draft. After clearing the hook and reloading, opening the source restored the note into Collected; final annotation revisions contain the recovered text.
- **F616:** The fresh failed save showed only the failure toast. A previous success string in DOM text was a hidden live announcement, not a second visible toast.
- **F739:** Day 2–4 calls used the advanced date. All 18 captured `today.active_ms` responses matched reviews saved by that instant. The Day 1 clock mistake described below is not a recurrence.

## Where the minutes went

Review below is the app's saved exercise time, not a stopwatch of focused attention. It includes time spent inspecting the screen. Reading was not continuously timed, so no total is invented. “Waiting” is the sum of captured action endpoints, including adding and AI waits; it overlaps the other columns and is not an exclusive time budget.

| Day | Review recorded | Reading/listening | Adding | Measured waiting | Lost / extra work |
| --- | --- | --- | --- | --- | --- |
| 1 | Mac 0:13.915; phone 0 | Seed, audio chapters, podcast passage, book; book sampling includes 8.5 s across a part boundary; total unmetered | 1:01.959 for four imports plus audiobook attachment | 1:38.474 | Video playback blocked by harness; not counted as product loss |
| 2 | Mac 2:04.825; phone 0 | Resume book/podcast; timed phone note and Find; total unmetered | Phone YouTube queue acknowledgment 0.427 s; completion not timed | 0:15.129 | Confidence choice required code inspection; lost duration unmetered |
| 3 | Mac 0:57.970; phone 0:21.235 | Resume, bar seek, reload, phone note and Finish; total unmetered | None | 0:12.856 | No confirmed lost work |
| 4 | Mac 1:07.165; phone 0 | Resume to book end, repeat replay, video Find, recover notes; total unmetered | Phone book text import unmetered | 0:13.361 | Confidence detour repeated; replay needs manual bar focus + Home + Play; lost duration unmetered |

Day 2's 324 ms answer-reveal endpoint and 13,691 ms grading-command measurement can overlap; do not add this table's waiting column to review time. Deliberate sleeps for playback, screenshots, and reproductions are not responsiveness measurements.

### Saved reviews, schedules, and endings

The assigned library's review JSONL and session JSONL were checked after each day. The final compact audit is [final-audit.json](final-audit.json); [verification.json](verification.json) compares captured Home totals with the saved records. Dates below are Pacific time. “Next due” is the persisted `state_after.due`, not an independently recomputed FSRS result.

| Day | Mac rating | Next due | End receipt |
| --- | --- | --- | --- |
| Dec 1 | Again, 13,915 ms | Dec 2, 08:00:31.672 | 1 review, 0 kept |
| Dec 2 | Good, despite AI Easy, 124,825 ms | Dec 4, 08:02:50.206 | 1 review, 1 kept, +2 days of memory |
| Dec 3 | Hard, 57,970 ms | Dec 5, 08:01:01.716 | 1 review, 1 kept, +1 day of memory |
| Dec 4 | Good, despite AI Hard, 67,165 ms | Dec 6, 08:01:09.762 | 1 review, 1 kept, +2 days of memory |

Phone's one Dec 3 Fact review saved Good, 21,235 ms, and a Dec 11 08:03:54.150 due date. Its ending showed 1 kept and +9 days of memory, matching the session receipt; memory gain is not the eight-day scheduling interval. Phone records are in [phone-final.json](phone-final.json). The Mac's recorded new-exercise count rose from 0 to 1 on each of Days 2–4. Due totals varied as time advanced and background exercises arrived; this run did not independently reconstruct the complete queue or saturate its limit.

Mac rating time totaled **4:23.875** across the four visits. The goal counts review, not listening. No goal crossing or bonus lap was exercised. Some ending screenshots were taken during the animation; the saved session receipts support the counts above.

## Felt slow

Every valid captured latency is listed below, slowest first, including fast actions for comparison. Measurements used `performance.now()` around the action or bridge request. Imports and AI checks showed progress; no blank interval over one second was established. “Command only” measures the bridge operation rather than the complete usable-screen transition. Reloads measure navigation completion only. Tap completion includes Playwright overhead and does not establish when visual feedback first appeared.

| Day | Action / endpoint | Milliseconds |
| --- | --- | ---: |
| 1 | Add probability-puzzle | 53,693 |
| 1 | Finish: key-point AI command (command only) | 20,780 |
| 2 | Explain grade (command only) | 13,691 |
| 4 | D4 grading after confidence | 13,207 |
| 3 | D3 Explain full grading | 12,715 |
| 1 | audio Finish question 2 check | 7,861 |
| 1 | Finish: first answer check (command only) | 7,394 |
| 1 | Add watch?v=5MgBikgcWnY | 4,829 |
| 1 | attach two-part audiobook | 1,319 |
| 1 | Add chaptered.mp3 | 1,306 |
| 1 | Add listener-book.md | 812 |
| 2 | phone YouTube queued | 427 |
| 1 | phone Play feedback | 379 |
| 2 | D2 confidence choice to answer reveal | 324 |
| 2 | podcast highlight Play from here | 252 |
| 2 | D2 Open in source | 240 |
| 2 | day reload | 110 |
| 3 | day reload | 95 |
| 4 | day reload | 89 |
| 1 | Start review | 66 |
| 2 | phone highlight Play from here | 56 |
| 3 | phone Fact check | 46 |
| 1 | seed Play feedback | 35 |
| 4 | video Find frustration | 33 |
| 4 | D4 Check before confidence | 32 |
| 2 | phone Find gap | 29 |

The 7,013 ms podcast Find entry in [timings.json](timings.json) is explicitly invalid: the script waited for a nonexistent selector. A first-question UI wait and the confidence-selection timeout were also harness mistakes and are not reported as product delay. The 830/850 ms standalone replay observations include a deliberate 700 ms dwell and are evidence samples, not latency measurements.

## What passed

- Mac recording play/pause, timestamp seeks, bar seeks, and 1.5x speed changes worked.
- Mac book position resumed at 0:14 on Day 2 and 0:17 after the Day 3 reload; the podcast resumed at 1:51 and then 8:54 on later visits.
- The book advanced automatically from file one to file two; sampled word-following matched the repeated book sections before the end/replay fault.
- The imported chaptered audio retained its two chapter headings/times, original MP3, and transcript; the two attached book files match their input hashes.
- The YouTube import retained title, author, publication date, timestamped captions, and chapters; transcript Find found “frustration” in 33 ms.
- Podcast Find located the relevant passage; its exact highlighted quote and successive notes persisted in annotation revisions.
- Podcast **Play from here** used 8:54; phone **Play from here** used 0:30, including on Day 4 after note edits and reloads.
- Phone Find returned the single “gap” match in 29 ms; an existing timed highlight changed to a Key point and its revised note persisted.
- Phone resumed the seed recording around 0:30–0:31 at 1.5x; tapping playback controls worked at 390 pt.
- Two Mac timed-note write failures showed a usable next step and recovered the drafts after reload, with final text verified in the library.
- Real AI Finish questions and Explain grading completed with wait feedback; selected ratings, including overrides, were the ratings saved.
- Phone Finish saved recall and explained that AI runs on the Mac; unsupported audio was queued with a Mac/transcript next step.
- Phone Fact review worked without AI and saved its rating and schedule to IndexedDB.

## Limits and reproducibility notes

- The main journey used one shared context with two pages at most. Phone mobile/touch options therefore also applied to the Mac page; the final independent replay script used a desktop context to check that finding. All contexts/pages and bounded scripts are now closed.
- **Day 1 clock caveat:** setting the phone clock changed the shared context's Mac clock too, briefly moving it backward within that day. The audio recall timestamp consequently precedes its capture timestamp. This is a test mistake, not evidence of lost data or a scheduling bug. Subsequent days were advanced once per context, forward only, without installing/fixing timers.
- Browser media state and word-following were checked; output sound was not independently listened to through a native device. The unusual “Chasing practice across general names” transcript wording is not reported as an ASR defect without acoustic verification.
- The phone library was its own seed and IndexedDB copy. The same book text could be imported, but its newly attached Mac audiobook and imported podcast were not actually synced across; phone multipart playback remains untested.
- The book is a short deterministic two-part fixture, not a commercial audiobook. The native video relay, actual phone sync, full-length listening, and system media controls remain coverage gaps.
- Findings are grouped from [log.md](log.md). No known open visual issue is re-reported; no claim is made that everyday use is now bug-free.
