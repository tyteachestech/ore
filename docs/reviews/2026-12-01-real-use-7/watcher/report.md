# Watcher — video and audio, real-use round 7

Used the supplied release pages and connected WebKit, Mac first and then iPhone, across four compressed dates: November 30–December 3, 2026. Imported two real YouTube videos, a direct MP3, a podcast episode page, a chaptered recording and an original EPUB with an attached audiobook. Read transcript portions, played audio in short pieces, changed speed, sought, highlighted across a timestamp, saved notes and a diagram, returned on later days, finished a video through its quiz, and reviewed its real AI-drafted exercises. On the separate phone seed, added the same links and used its existing recording for four-day playback, note, Finish and failure-recovery checks. **One new S2 finding reproduced twice.** YouTube playback could not run because this harness supplies no native player relay; the phone's podcast fetches failed and its library was not synced with the Mac. Those limits prevent claiming full video playback, cross-device resume, or phone audiobook coverage. These were short, instrumented journeys, not four full-length listening sessions. Earlier reports and known findings were checked; all output is confined to this folder and no repository source was changed.

## Findings

### 1. S2 — Video exercises lose their passage links, so checking an answer opens the wrong part of the transcript

**Mac. Reproduced 2/2, on two different exercises; the second attempt followed a fresh reload.**

I wanted to check the source behind a review answer. There was no quoted passage or timestamp, and **Open in source** reopened my old reading position around 11:39. The relevant explanation was earlier in the video. This cost two verification detours during Day 4: I had to locate the supporting words myself. The 349 ms opening time was quick; the missing destination was the problem.

From a fresh Mac page using this run's scratch library:

1. Open **The first 20 hours — how to learn anything**, Josh Kaufman. For a clean library, import `https://www.youtube.com/watch?v=5MgBikgcWnY`, answer its Finish questions and mark it Done; allow exercise drafting to finish and advance to a following day. Exact AI wording can vary.
2. Read around the 11:39 paragraph, then return to review. Review the source's exercise about viewers losing track of the cursor during a software demo. In this run this is exercise `01M8S5QYJW6FCHKKYF3JGKZXHF`, drafted from prequestion 2.
3. Answer and check it. After the check, use **Open in source**.
4. Observe the old 11:39 area with no passage marked, rather than the deconstruction explanation around 09:47.
5. Reload and repeat with the exercise asking when to move from tutorials to practice (`01M8S5QYJX23VS2MQHZAMNDFMM`, prequestion 3). Reveal its answer and open the source. It again opens the old area, with no marked passage, instead of the self-correction explanation around 10:21–10:57.

**Expected:** the exercise retains the supporting passages already collected for its prequestion; review shows the quote and opens that passage. **Actual:** both exercise files have `from: prequestion` and their prequestion number, but no evidence or annotation link. The source's saved prequestions do contain evidence. No active passage range was present in either source opening.

Evidence: [first wrong destination](d4-review-source-citation.png), [second exercise with no quote](d4-quote-missing-repeat.png), [second wrong destination](d4-source-repeat.png), [visible paragraphs and empty highlight ranges](source-jump.json).

Suspected cause: `packages/core/src/ai/enrich.ts:314–327` records the prequestion origin but writes evidence only for drafts associated with a Key point annotation. `apps/desktop/src/Review.tsx:371–379` falls back to annotation quotes, which these exercises lack; `Review.tsx:1248` therefore opens the source without a passage target. This is a different creation path from F892's fixed tutor-save problem. It is also distinct from F1022: here the **text itself is not anchored**, not merely the player's time. I make no claim about seeking the unavailable YouTube player.

## Known rows and excluded observations

No confirmed recurrence of a previously fixed row.

- **F1023 held:** aborted recording-file fetches showed **Try again** and recovered twice on Mac and twice on phone. Mac retained the podcast's 111-second position on the second recovery.
- **F525 held:** a folded transcript's Find said **Not found**. Manually unfolding it updated the existing query to **1/1** without retyping, on both attempts. The extra unfold is in the friction log; it is not the previously fixed stale-count defect.
- **F739 held for sampled writes:** review, Finish and capture dates followed the advanced page clock. The saved dates did not remain on Day 1.
- **F1022's YouTube half remains untested:** the harness has no player relay. The explicit player failure message is not reported as a new application failure.
- Forced landscape produced a blank-looking phone reading area. This was already excluded in round 2 and round 4: `apps/phone/src-tauri/Info.ios.plist:3–13` restricts the native app to portrait. No landscape product finding is claimed.
- The phone could not fetch either Oxford podcast URL and retained both in **Coming in**, with the hostname, a connection error and “Your Mac will try it.” This was a browser/network limitation in this run, not established as a product regression.
- A deliberately mismatched EPUB/audio pair was refused with a 21% match; the corrected book attached successfully. This was invalid test input, not a bug.

## What passed

- Mac YouTube imports preserved titles, author/date, timed captions and chapter headings; the long lecture retained timed transcript sections through its end.
- Direct MP3 and podcast-page imports produced playable audio and timed transcripts; originals were retained.
- An original EPUB accepted the matching audiobook, played with word-follow, and reopened at its saved position.
- MP3 Play responded in 61 ms; timestamp jumps played the requested moment; the podcast scrubber moved from 110.63 to 111 seconds.
- MP3 speed persisted at 1.25×; paused position reopened at 73 seconds on Day 2, and leaving mid-play resumed paused at 86 seconds on Day 4.
- Manual scrolling away from playing text exposed **Back to current**, which returned to the playing passage.
- A two-paragraph highlight containing `[01:03]` and its note were saved intact on Day 2; the Day 1 note reopened intact.
- The video's note diagram reopened the next day with its “Deconstruct the skill” label intact. It was drawn from the transcript because video playback was unavailable.
- Article **Listen** showed its bar and sentence highlight; leaving the source stopped speech (`speaking` and `pending` both false).
- The video's Finish quiz returned four real checks in 7.360–11.874 seconds with checking feedback; Done saved recall, finished the source and drafted exercises.
- A source read delayed by 1,600 ms visibly showed **Opening…** and became usable in 2,144 ms. This tests a delayed source read, not an independently arriving transcript during playback.
- Phone recording resumed at 30 seconds on Day 2 and 31 seconds on Days 3–4, paused; 1.5× speed persisted after changing it on Day 2.
- Phone source note edits and recall survived subsequent reloads and day changes; Finish saved `status: done` and the correct Day 4 date, with a clear AI-on-Mac message.
- Phone portrait player stayed at `x=8, y=712, width=374, height=72` while the transcript scroller moved to its bottom. Controls remained accessible. Scrolling was driven through the scroller; native finger-swipe physics were not tested.
- One phone seed Fact was checked and rated without AI; the chosen Good rating and next due date were stored correctly.

## Where the minutes went

These are measured components, **not estimates of total attention**. Reading/listening time was not continuously tracked. Adding and waiting columns overlap; do not add them together. Review credit comes from saved `elapsed_ms`, not wall-clock time spent inspecting code. AI checks inside a review can also overlap review credit.

| Day / device | Review credited | Reading / listening | Adding / attaching | Measured waiting | Lost effort |
| --- | ---: | --- | ---: | --- | --- |
| 1 Mac | 0:29.705; 1 rated, 0 kept | Short MP3/book playback, transcript note, diagram | 1:12.042 combined completion times | Import waits dominate; podcast page 44.549 s | Initial mismatched audiobook pair rejected; setup error, not learner defect |
| 2 Mac | 0:00; no ratings | Resume, cross-timestamp highlight, diagram reopen, video Finish, article Listen | 0:41.541 embedded course import | Four quiz checks total 35.957 s; reload 0.203 s | Folded Find required manually opening transcript |
| 3 Mac | 0:53.680; 2 rated, 2 kept | Podcast seeking, long-transcript Find, audiobook resume, interrupted MP3 | None | Injected slow opening 2.144 s; retry 0.188 s; full Explain-grade wait not measured | No additional confirmed defect |
| 4 Mac | 1:07.367; 2 rated, 1 kept | Source verification, interrupted-audio resume, repeated folded Find and recovery | None | Explain check 12.432 s; source open 0.349 s; retry 0.130 s | Two wrong source destinations; manual unfolding again. Lost minutes not timed |
| 1 iPhone | 0:00 | Seed recording, timestamp 00:30, note | Two YouTube links saved; two podcast URLs attempted | First YouTube Add queued in 0.080 s; complete import latency not measured | Same-source listening blocked by missing transcript/relay and failed podcast fetches |
| 2 iPhone | 0:00 | Resume, revise note, 1.5×, leave mid-play | None | No valid action timing captured | Forced landscape excluded; returned to portrait |
| 3 iPhone | 0:00 | Resume, note verification, recall, audio failure recovery | None | Retry 0.242 s | No additional confirmed defect |
| 4 iPhone | 0:18.654; 1 rated, 1 kept | Resume, portrait pinning, repeated recovery, Finish | None | Reopen 0.994 s; retry 0.276 s; Fact check 0.054 s | No additional confirmed defect |

### Saved-day accounting

Mac review totals were **29,705 / 0 / 53,680 / 67,367 ms**, exactly matching the captured `today.active_ms` for each day. The initial seed's historical reviews were excluded. The completed sessions saved reviewed/kept counts of **1/0**, **2/2**, and **2/1**; Day 2 had no review session. The Day 4 repeat source-link check ended with zero additional ratings. Day 3's end screen showed **2 kept, +5 days**; Day 4's completed session saved **1 kept, +2 days**. The initial Day 4 screenshot catches its animation, so the saved session is the count evidence.

- Day 1's Again was recorded November 30, 08:09:13 local, with the next FSRS due December 1, 08:09:13.
- Day 2's video was finished December 1, 08:06:15; its prequestion exercises were created that morning and appeared as new exercises on later days.
- Day 3's two Good ratings were due December 4 at 08:00:37 and 08:00:56.
- Day 4's Again was due December 4 at 08:00:49; its Good was due December 5 at 08:01:42.
- The final captured Mac due snapshots were 5, 6, 12 and 14 by day; new-today snapshots were 1, 0, 2 and 2. These are the app/CLI's counts, **not an independent replay of the whole seeded queue**. No daily limit was saturated.
- Phone days 1–3 wrote no new ratings. Day 4 saved one Good with **18,654 ms**, due December 11 at 08:01:52. End screen **1 kept, +9 days** matched its session record; Home showed **<1 of 10 min**. Its completed source and both versions of recall were present in IndexedDB's canonical file entries. Playback storage retained **31 seconds / 1.5×**.

Evidence: [Mac file audit](final-mac-audit.json), [captured Mac command results](calls.jsonl), phone file audits [1](phone-day1.json), [2](phone-day2.json), [3](phone-day3.json), [4](phone-day4.json), [phone playback storage](phone-storage.json), [phone end screen](p4-review-end-settled.png). The phone's seed on disk does not receive browser writes; its changed files were checked read-only in IndexedDB.

## Felt slow

Every valid captured action timing is listed below, slowest first. Timings use `performance.now()` around the action and stated readiness condition, including automation overhead. They measure **completion**, not time without feedback. None of these measurements establishes a >1-second blank wait or a >100-ms absence of initial feedback. The 57-ms Explain row is answer reveal while grading was still running, not AI turnaround; the 80-ms phone Add row is acceptance into the import queue, not a finished import.

| Time | Day | Device | Action / completion boundary |
| ---: | ---: | --- | --- |
| 44.549 s | 1 | Mac | Add podcast page |
| 41.541 s | 2 | Mac | Add embedded video lesson for folded transcript |
| 14.873 s | 1 | Mac | Add direct MP3 sleep episode |
| 12.432 s | 4 | Mac | Video Explain completed check |
| 11.874 s | 2 | Mac | Video quiz Check |
| 8.364 s | 2 | Mac | Video quiz 3 |
| 8.359 s | 2 | Mac | Video quiz 4 |
| 7.360 s | 2 | Mac | Video quiz 2 |
| 5.357 s | 1 | Mac | Add chaptered YouTube |
| 4.318 s | 1 | Mac | Add long lecture |
| 2.144 s | 3 | Mac | Delayed source opening (1600 ms injected) |
| 1.047 s | 1 | Mac | Attach matching audiobook |
| 0.994 s | 4 | iPhone | Phone reopen lecture |
| 0.806 s | 1 | Mac | Add practice EPUB |
| 0.798 s | 1 | Mac | Add chaptered MP3 |
| 0.349 s | 4 | Mac | Open in source from video exercise |
| 0.294 s | 1 | Mac | Add matching EPUB |
| 0.276 s | 4 | iPhone | Phone missing-file retry |
| 0.242 s | 3 | iPhone | Phone missing-file retry |
| 0.203 s | 2 | Mac | Day 2 reload |
| 0.188 s | 3 | Mac | Retry missing audio |
| 0.130 s | 4 | Mac | Retry missing audio |
| 0.080 s | 1 | iPhone | Phone add same YouTube — queued only |
| 0.061 s | 1 | Mac | MP3 Play |
| 0.057 s | 3 | Mac | Video Explain reveal (grade still running) |
| 0.054 s | 4 | iPhone | Phone check without AI |
| 0.031 s | 1 | iPhone | Phone Play |

## Remaining coverage limits

Actual YouTube playback, chapter-driven video seeking, resume on the same imported media across devices, phone audiobook attachment, native selection handles/keyboard, and a long-form listening session remain unverified. The long lecture was sampled, not finished. A chaptered audio fixture was imported, but a distinct chapter-control jump was not recorded well enough to claim a pass. Phone new transcript highlighting and phone Explain grading fallback were not completed; the phone review was a Fact. No missed calendar day, saturated new-exercise limit, ten-minute goal crossing or bonus lap was exercised. The delayed-read test does not cover a transcript arriving after a running player. Audio checks used clock progression and UI state; no acoustic recording was made. Findings therefore do not establish that everyday media use is bug-free.
