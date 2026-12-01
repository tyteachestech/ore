# Bookworm — four phone reading days, with Mac comparison

Used the supplied WebKit connection and release pages on November 30–December 3, 2026, moving clocks forward with `setSystemTime`. Phone came first (390×844, touch, dark OS appearance, 2× screenshots), followed by Mac comparison at 1280×800. Created and imported three original EPUBs on both devices: **River Evidence — Forty Chapters** (40 chapters, exactly 120,000 main-prose words, linked contents, 40 footnotes, pictures and tables), **Nested Atlas — Long Chapter Titles** (three heading levels), and **川の観察 — 記憶と証拠** (Japanese). Covered reading portions of chapters 1–6, distant navigation, Find, notes folds, highlights, text/page changes, landscape/portrait, overnight return, Finish and source review. One shared reader defect survived repeat checks. Actions were distributed across the four days; this was a compressed interaction simulation, not four measured 10–60-minute sessions or reading the entire 120,000-word book. Native keyboard/selection handles, actual device rotation, sync, missed-day scheduling, new-exercise limits and bonus laps remain unverified. Earlier rounds and relevant known findings were checked; no repository source was changed.

## Findings, most costly first

### 1. Light reading hides footnote previews and the return chip

**S2 · Mac and iPhone · shared cause.** A reader who switches to Light gets nearly black text on nearly black floating controls. Footnote content becomes unreadable, and the control for returning from a distant chapter looks almost blank. This is functional obstruction, not a colour preference.

1. From a fresh page, import `river.epub` through Add if absent, then open **River Evidence — Forty Chapters**.
2. On iPhone, tap **Aa → Light** and dismiss the sheet. On Mac, open **Settings → Reading → Light**, then close Settings.
3. Open the chapter outline and jump to another chapter, or Find `Observation 20-15`. Read **Back to where you were** at the foot of the text.
4. For the footnote variant, Find `Observation 01-03`, close Find and hover its footnote mark on Mac (tap on phone to preview). Repeat with chapter 3 after reopening.
5. Switch to Dark as a control.

**Expected:** both the note and return label remain readable in either page colour. **Actual:** foreground **rgb(42,44,49)** on background **rgb(40,40,40)**, about **1.06:1 contrast**. Dark gives light lettering, **rgb(207,207,204)**, on the same background. The action still works if the reader knows where it is; the wording and note content are what disappear.

**Repetition:** phone return chip on Days 3 and 4, including a reload, plus the nested book; Mac return chip on Day 1 and footnote previews on Days 1 and 2 using different chapters. The footnote-preview colour was measured on Mac; the phone preview was exercised in Dark, so its Light variant is not separately certified.

**Screenshots:** [phone repeat](d4-light-chip-repeat.png), [phone Dark control](d4-dark-chip-control.png), [phone nested book](d3-nested-light-chip.png), [Mac return chip](d1-mac-light-chip.png), [Mac footnote](d1-mac-footnote-open.png), [Mac footnote repeat](d2-mac-light-footnote-repeat.png). [Measured evidence](verification.json), [friction log](log.md).

**Suspected cause:** `apps/desktop/src/retro.css:313` assigns `.back-current` and `.tip` the dark `--bg-float`, while `apps/desktop/src/styles.css:934` sets the Light reader's `--text-read` to `#2a2c31`. The return control consumes that text colour at `styles.css:1131`. Both float classes therefore combine Light text tokens with a dark background. Related to F1043's fixed Light-page key-cap problem, but these are different controls; F1043's Finish button remained legible in this run.

## Known rows seen come back

No fixed row was confirmed to recur. F1028's contents links worked; F985/D386 notes were normalized and folded; F1026's position saving held at the tested exits; F1036's phone message correctly distinguished no exercises from nothing due. F1040-style highlight-note loss was not seen. The early-drawing selection/Find window in open F956 was not deliberately retested, and the run does not close it.

## Setup limitations and unconfirmed observations

- **Newly imported phone picture cannot be fetched by the supplied browser shim.** Mac renders the 400×150 SVG. Phone returns **404** from `/library-file/lib/items/…/assets/d5233739e2544b12.svg`; the image has `naturalWidth=0`, twice, before and after reload. IndexedDB contains the corresponding **265 bytes**. The phone seed on disk cannot contain the new import because this setup keeps its writes in IndexedDB. This is an unresolved serving boundary in the supplied test, not proof of native iPhone data loss. Native image display needs a device check or a browser route that serves newly imported binary assets. [Phone](d4-phone-figure-table.png), [repeat](d4-phone-image-repeat.png), [Mac](d4-mac-figure-table.png).
- **Keyboard and rotation are proxies.** A 390×500 viewport represented reduced writing space. It produced the known browser keyboard-height blank region, so no native keyboard obstruction is claimed. Landscape/portrait changed viewport dimensions; the checked text position returned within two pixels. Real iOS selection handles and native gesture arbitration were unavailable.
- **Selection/scroll limits.** Controls used taps on phone. The cross-paragraph highlight used a mouse drag in the touch page; the longer highlight used a browser selection range followed by the app's mouse-up handler. Fast scrolling used twelve bounded 620-pixel `scrollBy` steps with 80 ms pauses, not native inertial swipes. The saved results are verified, but those substitutes cannot certify thumb mechanics. No continuous frame trace was retained, so this does not certify every animation frame or every press's first 100 ms.
- The first Mac source-review attempt preceded exercise drafting and ended with zero reviews. Its transient message was missed by a selector expecting a question. A later attempt opened a new exercise after three exercise files existed. No failure or missing-message claim is made from that first attempt.
- The Mac's thin outline marks required reading `Outline.tsx` to discover the 300 ms hover. The phone's Sections control was explicit. This repeats prior scholar friction and is logged, not promoted as a new finding.

## Saved files, dates and counts

[Verification](verification.json), phone `d1-audit.json` through `d4-audit.json`, Mac `d1-mac-audit.json` through `d3-mac-audit.json`, and [Day 4 counts](d4-counts.json) are compact checks, not copies of the book. Phone audits read the changed files in IndexedDB; the seed folder is not treated as the destination of phone writes.

- Long-book import: **41 headings** including Contents, **40 normalized footnotes**, all **40 image references**, and the last `Observation 40-30` marker. Both devices recorded the same source text hash. All three Mac-kept EPUB originals match the generated files' SHA-256 hashes.
- Phone: a **90-character** cross-paragraph highlight with its Day 2 note, and a **1,369-character** selection spanning more than a phone screen with its Day 3 note. Both notes and their final annotation revisions survive Day 4. Timestamps are Dec 1 and Dec 2 at the simulated mornings. Nested Atlas is Done at **Dec 2, 08:01:42 Pacific**, with recall saved in `notes.md`; River remains Reading.
- Mac: the cross-paragraph highlight note persists. Nested Atlas is Done at **Dec 1, 08:02:42 Pacific**, with its recall retained. Its AI preparation records Codex, model and prompt version. Three exercises from this book were present by the successful source review. The source-review answer itself was deliberately revealed and rated Again; the separate finish quiz's AI mark could be corrected.
- **Phone ratings: zero on all four days.** Its two empty source-review visits have zero-review session endings. Reading, writing and finishing made no phone review-time claim.
- **Mac ratings in this run: one**, Dec 2 at **08:01:41.657 Pacific**, rating **1 / Again**, `elapsed_ms=50,275`. Its next due is **Dec 3 at 08:01:41.657 Pacific**. The session receipt has one review, zero kept and zero rescued; the settled end screen says **1 missed**, with accessible label **0 minutes today**, consistent with flooring 50.275 seconds. This includes automation dwell, not 50 seconds of claimed focused thought.
- Day 4 at approximately 08:00: Home's `active_ms=0`, `new_today=0`; the week retains **50,275 ms on Dec 2**. The rated exercise's due time is still ahead that morning. The current due response has 13 entries; the rated exercise is absent. The entire queue was not independently replayed. `packages/core/src/study.ts:142–145` caps each rated exercise at three minutes; reading has not inflated that count.

| Return | Passage checked | Before → after screen y |
|---|---|---:|
| Phone Day 1 → 2 | Observation 02-10 | 129 → 129 px |
| Phone Day 2 → 3 | Observation 04-15 | 158 → 158 px |
| Phone Day 3 → 4 | Observation 05-14 | 288 → 289 px |
| Mac Day 1 → 2 | Observation 02-10 | 290 → 290 px |
| Mac Day 3 → 4 | Japanese passage before third chapter | 52 → 53 px |

Absolute scroll offsets can change as folded matter and parked text are laid out. These checks compare the visible passage and its screen position, not just `scrollTop`. They are paragraph-position checks; no character-by-character line identity across font changes is claimed.

## What passed

- All three EPUBs imported on both devices with title, author and date; Japanese text and headings remained readable.
- Contents links reached their chapters; Back returned to the earlier reading location.
- Forty-chapter and nested outlines reached selected destinations, including `Detailed case 2.2`.
- Distant Find and Japanese Find worked; Japanese search returned three matches for the repeated phrase.
- Footnote preview worked in Dark, and chapter Notes rows opened and closed.
- Highlights spanning a paragraph break and a full screen retained their notes across days.
- Text size/page changes preserved the same passage; portrait restoration stayed within two pixels in the checked case.
- Finish saved recall and Done status; phone explained its AI boundary; Mac generated exercises and source review opened one.
- The learner's chosen Again was saved once, with the intended simulated date and future due date.
- No lost notes, changed book body or crash was observed.

## Phone and Mac comparison

| Task | Phone | Mac | Assessment |
|---|---|---|---|
| Import EPUB | Choose file, then open from list/search | File fills Add; submit the batch | Both work; phone batch UX was not tested |
| Outline | Tap current chapter/Sections; sheet | Hover thin marks at right | Both navigate; Mac discovery cost logged |
| Contents / Find / return | Works | Works | Shared Light-page return defect |
| Footnote / Notes | Tap previews; Notes unfolds | Hover previews; Notes unfolds | Same source content; native Mac click-to-jump not certified in shared touch context |
| Appearance | Aa sheet in reader | Settings → Reading | Both keep passage; phone reaches controls more directly |
| Highlight note | Popup; reduced-height proxy typed/saved | Popup; note saved | Native keyboard/handles unverified |
| Finish / exercises | Recall saved; Mac handoff stated | Real key points, check, drafts and review | Intentional AI boundary; no unexplained missing phone AI feature filed |
| Picture | Browser route 404 after import | Renders | Test setup limitation; native phone unresolved |

## Where the minutes went

These are measured components, not a fabricated full time budget. Reading/composition dwell and diagnosis were not continuously metered. Waiting below sums recorded successful action endpoints, including ordinary transitions; it is not all silent waiting. Adding is separated on Day 1. The Day 2 total includes the scroll loop's intentional 0.960 seconds. AI durations are backend measurements with visible waiting states.

| Day | Review credited | Reading | Adding | Waiting / other measured actions | Lost / repeated effort |
|---|---:|---|---:|---:|---|
| 1 · Nov 30 | 0 | Chapters 1–2, contents, note, appearance; unmetered | 1.213 s | 1.278 s | Light return label/footnote hard to read; duration unmetered |
| 2 · Dec 1 | 0 | Chapters 3–4, note, fast scroll; Mac finish quiz | 0 | 40.004 s | 23.154 s key points + 12.251 s answer check; outline discovery required code |
| 3 · Dec 2 | 50.275 s Mac; 0 phone | Chapter 5, nested book, recall; unmetered | 0 | 1.946 s | Repeated unreadable controls; an early source-review visit before drafts |
| 4 · Dec 3 | 0 | Chapter 6, Japanese, retention and image checks; unmetered | 0 | 2.414 s | Two phone image failures; native image result unresolved |

## Felt slow

Every retained measurement, slowest first: [felt-slow.md](felt-slow.md); raw [timings.jsonl](timings.jsonl). Slowest: **23,154 ms** key-point preparation, **12,251 ms** answer checking, **954/880 ms** phone long-book reopen, **809 ms** rating-to-next-question, and **373–444 ms** phone outline jumps. No repeatable silent wait over one second was established. Failed locator waits, screenshots, source inspection and intentionally delayed probes are excluded; the automation sometimes used an incorrect control name, which is not app latency.

## Cleanup

Only `codex-out/bookworm/` was written directly. Imports, annotations, finish and rating went through the app. One context, at most two pages; the phone stayed open through its four-day journey, then one supplemental verification page checked imported images on Day 4. All owned pages/context are closed. No servers, browser processes, live library, installed app, repo source, commits or pushes were changed. Git showed no tracked changes. Inspected checkout: `b364a07df9e178bfc464faa5e895fbe3b4d782e8`; the served build's exact commit was not independently established.
