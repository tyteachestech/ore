# Phone: four-day learner run

Used the supplied iPhone build in remote WebKit at 390×844, touch, dark, 2×, over November 30–December 3, keeping one continuing page for the retained journey. Covered ten ratings and four goal endings, pasted-source import, reading, a paragraph highlight and its note, source notes and later edits, new skill, filing, rename, pin, archive/restore, exercise edit, library search, daily-goal change, Finish/recall, and two failed Feed subscriptions. Reviewed earlier report findings and the specified known rows. This is a compressed simulation with clock-advanced thinking time, not four human-length sessions. Native simulator, real keyboard/home indicator, OS selection handles, lock/unlock, sync, successful Feed reading, Explain grading, new-exercise saturation and an exhaustive every-control audit were not completed. No product files were changed.

## Findings

**No new product finding met the twice-reproduced threshold.** No demonstrated data loss, crash, wrong rating, or broken existing-exercise review loop. This does not establish that the entire standalone phone loop works: new AI exercises and the Feed could not be exercised successfully.

## Friction and limitations, ordered by consequence

### Standalone learning stops short of generating new exercises

The short source imported, accepted a highlight, notes and a recall, and became Done. No exercise for that source exists in the final phone writes. The phone explicitly excludes AI calls (`apps/desktop/src/phone/core.ts:60`, `:273`), and this run supplied no phone AI. Thus this journey demonstrates reviewing seeded exercises and capturing new material, but **does not demonstrate replenishing the review queue without a Mac**. The final Finish screen saved the recall without grading it. This is a known platform boundary, not a newly reproduced bug. Other Mac capabilities not available here: AI answer checking, tutor answers, and AI-drafted reading questions. These were not individually retested against a Mac in this phone-only run.

Evidence: `d4-finish.png`, `d4-recall-result.png`, `d4-final.json`. The finished source has `finished_at: 2026-12-03T16:06:12.753Z`; its recall and notes are saved, with no associated new card file.

### Feed subscription failed twice in the supplied browser

On Days 3 and 4: Feed → Follow → enter `https://simonwillison.net/atom/everything/` → Follow. Both attempts retained the link and showed “Couldn’t reach simonwillison.net. Check your connection and try again.” Day 4 reached that refusal in **1,142 ms**, with a busy state first. Expected a subscription and posts; actual was a recoverable refusal. Browser cross-origin/network behavior was not isolated from the service, so this is **not assigned a product severity** or called a native iPhone regression. Later, post swipes, retaining a feed article, and F982 could not be tested on this empty feed.

Evidence: `d3-feed-error.png`, `d4-feed-refusal.png`. Pulling the empty Feed with synthetic touch events left it usable (`d4-pull.png`), but this proves neither native rubber-banding nor successful refresh.

### Touch and rotation checks have important limits

- Actual successive touchscreen taps highlighted the first paragraph and opened its note. The initial `tapCount` attempt did not produce the intended double tap; that was a harness mistake, not a finding. Reading the double-tap implementation was necessary to correct the test (`Reader.tsx:3490`).
- Long-press source menus and left-edge back navigation were exercised with dispatched touch events. These are weaker evidence than a native finger gesture. Source → note → back to source → back to list preserved edits.
- Forced browser landscape produced a blank-looking reading surface. Native configuration explicitly permits portrait only (`apps/phone/src-tauri/Info.ios.plist:3–13`); the keyboard calculation also assumes portrait (`PhoneApp.tsx:775`). Excluded from findings.
- Effective touch-area samples are in `targets.jsonl`: Settings, empty Feed, source note and settled review picker samples had no undersized visible target. Reader Note measured 41.5 pt horizontally, although its box was 44.27 pt. A deliberate edge touch successfully opened Note, so the hit-test measurement alone is **not a confirmed interaction failure**. Home's first measurement also overlapped navigation animation; it is not a stable target finding.
- The supplied browser has no native keyboard or home indicator. Neither keyboard obstruction nor safe-area handling is certified. No claim that every control on every visited screen passed 44 pt.

## Saved data and day checks

Phone writes were read from IndexedDB, where this browser's canonical changes live; the seed directory is not rewritten by this page. Snapshots: `d1-final.json`, `d2-final.json`, `d3-final.json`, `d4-final.json`, `final-files.json`. `audit.cjs` produces `audit.json`.

| Day | Ratings saved | Credited review | Ring after session | Receipt: kept / memory days |
|---|---:|---:|---|---|
| Nov 30 | 4 Good | 691,106 ms (11:31.106) | 12 / 10 min | 4 / 67 |
| Dec 1 | 2 Good | 345,931 ms (5:45.931) | Goal met, 5-minute goal | 2 / 14 |
| Dec 2 | 2 Good | 350,330 ms (5:50.330) | 6 / 5 min | 2 / 21 |
| Dec 3 | 2 Good | 340,868 ms (5:40.868) | 6 / 5 min | 2 / 47 |

All ten chosen ratings and their dates match the stored rows. All four nonempty session counts match the number rated; kept counts match the displayed receipts. The day opened with zero minutes again on Days 2–4, and the five-minute goal survived subsequent reloads. Credited time uses `min(elapsed_ms, 180000)` per exercise; deliberate 170-second clock advances supplied most of it. The daily counter excludes reading and editing time. Receipt memory-day values were compared with stored receipt fields, not independently recomputed from FSRS.

`audit.json` lists before/after due dates for every rating. Every rated exercise's stored prior due date was earlier than its rating. The Day 1 exercise due December 3 at 16:09Z was not yet due during the Day 4 08:00 session; absence then is appropriate. This is not a full replay of all seed history or proof of whole-queue ordering. No day was missed and no new-exercise limit was saturated.

The imported source retains the original full text, renamed title, `practice-lab` skill, pin, done state and recall. Archive/restore left no archive marker. Highlight quote and note persisted across days. The exercise answer edit is stored in `cards/01M8PZBMGNKNYPGF390G6WS269.md`. Day 4 intentionally replaced the source note with revised prose; that is an explicit test edit, not lost recall data.

## Known rows seen come back

None confirmed. F982 was not reachable without a successful feed subscription. No new claim is made for the excluded open rows.

## What passed

- Pasted Markdown opened as a readable source with headings and its complete ending.
- Double-touch paragraph highlight and its note saved and survived the next day.
- Source note survived reload and accepted a later edit.
- New skill, source filing, rename, pin, archive and restore persisted.
- Search found and reopened the renamed source.
- Exercise answer edit saved, then the exercise accepted the learner's chosen rating.
- Daily goal changed from 10 to 5 and persisted across days.
- Four review sessions reached an end screen and saved correct counts and calendar dates.
- Finish saved the recall and marked the source Done without pretending to grade it.
- Owned context closed; shared WebKit and servers were left running.

## Where the minutes went

| Day | Review | Reading | Adding / organizing | Measured waiting | Lost / recovery |
|---|---|---|---|---|---|
| 1 | 11:31 credited, mostly simulated | Short original passage; note | One source | Add 206 ms; next-exercise 90–183 ms | Incorrect selectors/double-tap setup; tester time, not learner loss |
| 2 | 5:46 credited, mostly simulated | Reopened source and note | Skill, filing, rename, pin, archive/restore, goal | Reload 1,216 ms; review transitions 50–95 ms | None confirmed |
| 3 | 5:50 credited, mostly simulated | Highlight and note | Exercise edit; attempted Feed | Reload 986 ms; edit 93 ms; Feed failure duration not validly timed | Feed unavailable; forced landscape excluded |
| 4 | 5:41 credited, mostly simulated | Recall, reopen and note revision | Finish; Feed retry | Feed refusal 1,142 ms; review transitions 78–92 ms | Feed still unavailable; target investigation did not establish a bug |

Reading/organizing duration and recovery time were not continuously metered. They are **unmeasured**, not zero. Automation/tool time is not presented as human learning time.

## Felt slow

See `felt-slow.md` for every valid recorded action interval, slowest first, and exclusions. These use host `performance.now()` around the action and readiness check. They include automation overhead; a completion over 100 ms does not prove no initial feedback. No twice-reproduced blank wait over one second was established.
