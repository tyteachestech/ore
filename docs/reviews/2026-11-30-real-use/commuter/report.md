# Commuter — five iPhone days

Used the supplied phone app in shared WebKit at **390×844, touch, dark, 2× screenshots**, November 30–December 4, 2026. Each retained day had review, book/notes, and Feed/Home bursts. Covered nine Fact ratings, same-day interruptions, long-text reading/Find/highlight, source and highlight notes, saved questions, Later, mute words, preview disposal/retention, read-mark Undo and note-save recovery. **One confirmed S3 finding; no demonstrated lost saved data or blocked daily loop.** The seed contains 288 Fact exercises, no Explain exercises, no feed and no long book; added a 467 KB public-domain Franklin text file and followed a real feed through the UI. Skipped native iOS simulator/keyboard/selection handles, true background/lock lifecycle, missed days, goal/bonus lap, audiobook, EPUB chapter Notes folds, real AI, sync, and live Mac testing. The tutor is Mac-only by D227/D382; passage help was attempted through visible reader/Collected controls, but no tutor turn could run. This is a compressed scripted journey, not five human-length study sessions. [Friction log](log.md) · [audit](audit.json) · [all action timings](felt-slow.md).

## Findings

### C1. Yesterday’s posts look new today — S3, iPhone

**Learner cost:** the Feed’s date labels misstate which day a post appeared. On a short morning check, older material looks newly published, and the learner has to open or independently date it. Ordering and saved timestamps remain correct. This was the only twice-verified new problem in the friction log.

1. From a fresh phone page at **November 30, 2026, 08:00 Pacific**, open the drawer → Feed → Follow and follow `https://simonwillison.net/atom/everything/`. The saved response is [simon.xml](simon.xml); use that fixture when the live feed has rolled past these posts.
2. Read the dates beside **Lenny’s Podcast: Coding is solved—now what do we do?** and **sqlite-utils 4.2.2**. Both were published November 29 Pacific, but say **Today**.
3. Move the same page forward to December 1, 08:00 Pacific with `page.clock.setSystemTime`, reload, open Feed and choose Recent if Later is selected.
4. The same November 29 posts now say **Yesterday**, although they are two calendar days old.

**Expected:** calendar-relative dates: Yesterday on November 30, Nov 29 on December 1. **Actual:** Today for any post younger than 24 hours, Yesterday for any post 24–48 hours old. Lenny’s timestamp is `2026-11-29T23:58:09Z`, **November 29 at 15:58 PST**; sqlite-utils is `2026-11-29T22:28:22Z`. The browser’s time zone was verified as America/Los_Angeles.

**Reproduction:** **2/2 daily visits**, across a reload, affecting two independently dated posts; also saw a November 28 Later post labelled Yesterday on November 30. This is not a time-zone ambiguity. Evidence: [Day 1 Today](day1-feed-later.png), [Day 2 Yesterday](day2-feed-dates.png), [exact date evidence](date-evidence.json), [feed response](simon.xml).

**Suspected cause, confirmed by inspection:** `apps/desktop/src/feed-actions.ts:108–114`, especially line 111, floors elapsed milliseconds divided by 86,400,000 instead of comparing local calendar dates. Both device UIs share this helper; the Mac implication is inferred, not live-tested. No matching known row was located. No fix or findings-registry edit was made.

## Known rows and unconfirmed observations

- **No confirmed recurrence of a fixed row.** F739’s advancing dates held; each retained day used a forward-only clock change before reload.
- **F956 / early touch after a long book opens:** observed once on Day 3, with a second tap working later. Not refiled and not claimed as two independent reproductions. [Highlight after retry](day3-highlight-ready.png).
- The whole-book paste stall occurred in discarded setup, recovered eventually, and was not repeated. File import succeeded. It is an unconfirmed observation, not a new S1 finding.
- Specified known rows and visual taste were not promoted into findings.

## What passed

- Same-day interruption restored the exact typed answer on Days 1–3; leaving before a rating saved no rating for that attempt.
- All nine retained ratings exist once, retain the selected Good rating, and have forward next-due dates.
- All five day totals match the saved review logs; the weekly Home history keeps each day short.
- All five rated-session receipts match their rating count, memories kept and rounded capped stability gain.
- All 156 dated entries in the final 166-entry due queue match the latest saved review history; none of the nine just-rated exercises reappears before its new due date. Ten unreviewed exercises occupy the remaining entries. The new-exercise limit was not exhausted; `new_today` remained zero.
- The long book reopens around the saved reading passage; Find reaches the passage, and its highlight, edited highlight note and revised source note survive later days/reload.
- Collected stores a question and my manually written answer; no AI answer is implied.
- Leaving an unannotated Feed preview removes its temporary source, while its Later mark persists. Writing a note keeps the article as a normal source and makes it available on Home.
- Mute words removes matching posts and survives reload; left swipe saves Later, and right-swipe read marking has a saved Undo inverse.
- The controlled note-write failure leaves the old file intact and preserves typed text; clearing it and leaving saves the new text. [Error](day5-note-failure-second.png), [failed file snapshot](day5-failed-save.json), [recovered files](day5-note-retry.json).

## Daily file reconciliation

Phone writes are in IndexedDB, not the seed directory. The snapshots contain its changed Markdown/YAML/JSONL files; [audit.cjs](audit.cjs) reads those plus the seed’s existing review files. A final read-only call through the loaded phone core captured Today and Due in [day5-current-queue.json](day5-current-queue.json). No direct library writes were made.

| Day | Ratings | Credited review | End receipt | Home week |
|---|---:|---:|---|---|
| 1 · 2026-11-30 | 1 | 920 ms | 1 kept; +30 days | short |
| 2 · 2026-12-01 | 1 | 924 ms | 1 kept; +24 days | short |
| 3 · 2026-12-02 | 1 | 941 ms | 1 kept; +30 days | short |
| 4 · 2026-12-03 | 3 | 29996 ms | 3 kept; +24 days | short |
| 5 · 2026-12-04 | 3 | 33971 ms | 3 kept; +41 days | short |

Total retained review credit: **66,752 ms**, all below the ten-minute goal. First three days deliberately use fast scripted interruption probes, so subsecond totals are real app records, not plausible human study times. Days 4–5 include inspection time while the exercise is visible. End-screen text was fully observed on Days 4–5; earlier screenshots include animation frames, so their settled visual totals are not all certified. The saved receipts and later Home history are verified for all five days. Day 5’s settled end explicitly exposed **0 of 10 minutes**, **3 memories kept**, **+41 days**, matching its 33,971 ms. Review time is per rated exercise and capped at three minutes (`review-session.ts:414–433`, `study.ts:145`); reading is excluded.

## Where the minutes went

Measured action durations include Playwright’s wait for controls and transitions, and overlap other columns. **Do not add them to review time.** Reading/composition and lost effort were not separately metered; a complete wall-clock allocation cannot be reconstructed. Setup, selector debugging and report writing are excluded.

| Day | Review credited | Reading / notes | Adding | All measured action duration | Lost / repeated effort |
|---|---:|---|---|---:|---|
| 1 | 0.920 s | Not separately timed | 583 ms of measured actions | 5.886 s | Date verification; setup excluded; duration unmeasured |
| 2 | 0.924 s | Not separately timed | None | 5.496 s | Date verification; no tutor route; duration unmeasured |
| 3 | 0.941 s | Not separately timed | None | 3.716 s | Second highlight tap; duration unmeasured |
| 4 | 29.996 s | Not separately timed | None | 3.702 s | Wrote own answer without tutor; duration unmeasured |
| 5 | 33.971 s | Not separately timed | None | 5.139 s | Injected note failure and recovery; duration unmeasured |

The largest completed content wait was **1,301 ms** to open a Feed article; the next longest measured action was **948 ms** to return to Today. Neither establishes an invisible wait: the Feed has an Opening state, and drawer/screen transitions contribute to the timings. The note-error check used a 1,500 ms observation window, so that is an upper bound rather than measured first feedback.

## Felt slow

[Every one of the 136 retained action measurements, slowest first](felt-slow.md), with raw values in [timings.json](timings.json). The table includes sub-100 ms actions for completeness. Measurements use `performance.now()`; no screenshot delay is included. **Limitation:** first visible feedback was not continuously instrumented, so the requested 100 ms acknowledgement threshold is not exhaustively checked. Failed selectors are automation errors and excluded, not dead-button findings.

## Scope, parity and cleanup

- Checkout inspected: `f5303e26aee9b06c215cb30da7facf84aa3947a3`. The supplied phone endpoint served Vite development modules; these are not release-phone performance benchmarks. Mac was not opened, as this persona is iPhone-only. Parity comparisons use shared implementation and the project’s Mac rules.
- Used the iOS check skill’s Books/Notes/Mail expectations. Apple describes [selection, highlight and notes in Books](https://support.apple.com/en-bh/guide/iphone/iph17bf340c1/ios) and [standard gestures](https://developer.apple.com/design/human-interface-guidelines/gestures). No native simulator was started because this run forbids starting extra apps/browsers. Synthetic swipe/hold events verify app handlers, not native gesture arbitration, rubber banding, haptics or text handles. The 390×510 layout probe does not certify the keyboard.
- The source is the [GITenberg mirror of Franklin’s public-domain autobiography](https://raw.githubusercontent.com/GITenberg/Autobiography-of-Benjamin-Franklin_20203/master/20203.txt), imported through the file chooser. Gutenberg itself returned maintenance HTML; that HTML was not imported. Plain text lacks the EPUB Notes markup, so folded chapter notes and audiobook attachment are outside this run.
- One initial context was discarded after the paste incident. The retained five days used one context/page, moving forward only. The initial context’s single rating is excluded from all totals. Real Feed responses were passed through with a CORS header; no response contents were rewritten. Native network transport remains unverified.
- Only `codex-out/commuter/` was written directly. No source file, findings row, seed file, installed app, Git commit, server or watcher was changed. The own context/connection close path was requested; after its client lingered, only that driver was interrupted. No looping script remains and supplied services were left running.
