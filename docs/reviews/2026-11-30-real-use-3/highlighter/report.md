# Highlighter — four-day reading journey

Used the supplied release Mac page on November 30, December 1 and December 3, and the separate iPhone page on December 2, in connected WebKit at 1280×800 / 390×844 with 2× screenshots. Covered drag, double-click and keyboard highlights; two paragraphs, a list, footnote, code, table cell and display formula; overlap, edge extension/shrink, Key points, note creation/edit/removal, remove/Undo, Collected groups and passage return, unchanged reimport, a real tutor-created exercise and its later Explain review. The 238-source seed had no long text (largest 4,350 bytes), so imported an original 8-section EPUB, SQLite’s real datatype article, an original VTT transcript, and a short formula/table companion. **One confirmed S2 finding.** These were compressed reading visits with five controlled ratings, not four full 10–60-minute sessions. Skipped native iOS selection handles/keyboard, actual video playback and live video import, sync, changed-text reanchoring, full review goals/bonus laps, and new-exercise-limit saturation. Read the supplied agreements, daily-session design, relevant known rows and earlier real-use reports; did not repeat their findings as new.

## Findings

### H1. A visible table inside a quotation cannot become an exercise

**S2 · Mac · reproduced 2/2, including reload/reopen.** This stopped the intended reading-to-review step. The cell and its row are legible, but Ore refuses the exercise. A plain table in the companion source succeeds, so this is not a general inability to save exercises.

1. From a fresh Mac page, add `https://sqlite.org/datatype3.html`, or open **Datatypes In SQLite** if it is already present.
2. Go to **3.1.1. Affinity Name Examples**.
3. In the **Resulting Affinity** header, press **Cover this column**.
4. Right-click the covered **TEXT** cell beside the row beginning **CHARACTER(20) VARCHAR(255)**.
5. Choose **Make an exercise of this cell**.
6. Reload, reopen the source, and repeat steps 2–5.

**Expected:** save an exercise whose answer is TEXT, using the displayed row and column as its question.

**Actual:** “Couldn’t make the exercise: ‘CHARACTER(20) … TEXT CLOB’ and ‘TEXT’ aren’t in one row of a table in Datatypes In SQLite.” No exercise is saved. The second press reached the error in **460 ms**. The first action also failed; its attempted success-endpoint timer is excluded from latency totals.

**Evidence:** [first error](d2-cell-result.png), [repeat after reload](d2-cell-failed-repeat.png), [requests](requests.jsonl), and `table_attempts` in [audit.json](audit.json). The imported source’s table rows begin with `> |`, as shown in its canonical `doc.md` and the Day 2 snapshot.

**Cause supported by source inspection:** `packages/core/src/cell.ts:21` recognizes table rows only when the trimmed Markdown line starts with `|`. It ignores the `> |` rows of a table inside a blockquote. Line 22 then gives the misleading “aren’t in one row” error. The Reader correctly passes the visible row, column and answer at `apps/desktop/src/Reader.tsx:442–446`. No matching existing findings row was found.

**Related friction, not a second bug:** I initially right-clicked the visible cell and found no exercise action. Reading `Reader.tsx:454–461` revealed that it exists only after covering the column. This prerequisite cost exploration and a code lookup. The menu restriction is intentional in the current implementation; this report does not treat changing it as an approved design decision.

## Known rows seen come back

No fixed row was confirmed to recur. The named open exclusions were not refiled. A first phone transcript double-tap did nothing; a fresh coordinate read after settling succeeded in 67 ms. The initial attempt is confounded by layout/scroll timing and does not establish a regression of F856 or a new F956 case.

The earlier returner report already describes the folded Highlights group after pressing its count; it is not filed again here. Mac clock propagation worked, unlike the setup problem in the first round.

## Saved-data and daily checks

[Audit](audit.json) · [daily checks](day-checks.json) · [audit script](audit.py) · [daily-check script](check-days.py).

| Day/device | New ratings | Saved review credit | Daily new count | End receipts |
|---|---:|---:|---:|---|
| Nov 30 Mac | 1 Good | 64,342 ms | 0 | 1 kept, 1 rescued, AI gem, +30 memory days |
| Dec 1 Mac | 1 Good | 6,542 ms | 0 | 1 kept, 1 rescued, Teaching gem, +24 memory days |
| Dec 2 iPhone | 1 Good | 7,204 ms | Not independently captured | 1 kept, 1 rescued, AI gem, +30 memory days |
| Dec 3 Mac | 2 Good, including the new Explain exercise | 63,619 ms | 1 | Separate sessions: 1 kept/+30 days; 1 kept/+2 days |

- **23/23 captured Mac Today replies** match sums of the saved review records at each request time. Review credit is capped at three minutes per exercise (`packages/core/src/study.ts:142–145`); none of these five ratings reaches the cap. Reading did not inflate these totals. The end-screen screenshots were sometimes taken during their animation; canonical receipts above are the reliable counts.
- Mac eligible totals moved **162→161**, **172→171**, then **173→171** on its three study dates. The brief Dec 2 Mac load, used only to advance dates one at a time before Dec 3, shows zero review time. Phone history is a separate copy and does not enter Mac totals.
- All four captured Mac queues contain no future-due live exercise without a relearn exception. This checks eligibility, **not a full independent replay of queue ranking or FSRS math**.
- Saved next due dates for the Mac ratings are Jan 15, Dec 20, Jan 16, and Dec 6, respectively; the phone rating is due Jan 17. These match the CLI results and canonical review records. The book’s new exercise was created Dec 1, appeared as **New** in the Dec 3 source review, and its first Good scheduled Dec 6.
- The tutor exercise saved its selected-passage evidence and `codex / gpt-6.2-sol / tutor@22`. Real grading marked both rubric points; the learner explicitly chose Good. [Generated exercise](d2-highlight-exercise-ready.png), [graded response](d4-explain-feedback.png).
- Day 1: **7 active book highlights**. Day 2 and Day 4: **12 active highlights** across the four test sources. Day 3 phone: **3 active highlights** across the book, article and transcript. Every active `exact` equals the source body slice at its stored `start/end`; no duplicate `(start, end, exact)` records or orphaned anchors. Revisions are edits to the same ID, not extra highlights. Deliberate overlap remains two distinct selections.
- Formula selection saved the whole `$$…$$` expression. The two-paragraph highlight preserves both paragraphs in order. The shortened edge ends at **A reference point**, without retaining the extended words.
- Reimport returned `changed: false`, `moved: 0`, `removed: []`, `unplaced: []`; the article’s selections stayed on their words. This does **not** test relocation after the website changes.
- Phone persistence was checked in IndexedDB, not the unchanged seed directory. The book note’s first text, revision, and deliberate removal are in its annotation history. Article and transcript notes remain saved.

## What passed

- Drag selections across two paragraphs and inside a list, code block, table cell, formula and footnote save the intended text.
- Mac double-click selects the sentence; phone double-tap selects the paragraph/cell, consistent with their different gestures.
- Arrow navigation followed by H creates a highlight from the focused passage.
- Highlight edges extend and shrink; overlapping selections survive as separate, correctly anchored records.
- Key point intent persists; highlight notes can be written, edited, removed and reopened.
- Remove highlight in Collected followed by ⌘Z restores it and its saved identity.
- Collected shows the expected groups and counts, and opens the passage from its row.
- Back to where you were returned to the same reading passage twice. The detailed repeat preserved notebook 7 entries 6–8 on screen; scroll offset changed by 210 px as the passage was positioned, so this is a passage-return pass, not pixel-identical restoration. [Return evidence](return-check.json).
- An ordinary table cell successfully became **Mean · Meaning? → Average of the readings**.
- A highlighted book sentence became a cited AI exercise, then a new Explain review on Day 4.
- A forced highlight-note write failure displayed its reason in 25 ms; reopening retained the unsaved draft, and Enter after clearing the fault saved it.
- Immediate in-app Home navigation after saving a highlight note retained it on return.
- Phone book, saved article HTML and transcript imports were readable; thumb highlights and notes persisted without AI.

## Where the minutes went

Review is the app’s recorded active time, including time spent operating the test. Reading dwell and investigation were not continuously timed, so no invented reading or lost-minute totals are supplied. Waiting overlaps other columns. Endpoint sums include normal successful transitions and automation overhead; they are not all avoidable delay.

| Day | Review | Reading | Adding | Waiting | Lost / rework |
|---|---:|---|---|---|---|
| 1 | 1.072 min | Book, first section and footnote; dwell unmeasured | EPUB: 0.834 s to text | Measured non-import endpoints listed below | No confirmed product loss |
| 2 | 0.109 min | Article, formula companion, transcript; dwell unmeasured | 3 sources; formula/transcript endpoints 0.831/0.825 s; article UI duration invalid | Tutor response observed by 20.092 s; usable exercise observed by 53.847 s, both upper bounds with polling gaps | Two refused table exercises; one prerequisite code lookup; investigation time unmeasured |
| 3 | 0.120 min | Same three source kinds on phone; dwell unmeasured | EPUB, saved HTML, VTT; HTML/VTT endpoints 0.815/0.817 s | Home 1.125 s; other endpoints below | Article link failed; used saved HTML. One unsettled double-tap retried |
| 4 | 1.060 min | Reopen, note failure/recovery, Collected trips, book exercise; dwell unmeasured | 0 | Failure feedback 0.025 s; repeat Back 0.069 s; full AI grade latency not captured | One note re-entered after earlier browser-context closure; see limitation below |

## Felt slow

Every completed endpoint measurement is in [felt-slow.md](felt-slow.md), slowest first; raw values are in [timings.jsonl](timings.jsonl). Timers use Node `performance.now()` around the action and stated endpoint. These are not first-frame latency measurements. No twice-confirmed interval over one second with **nothing** shown was established.

The tutor’s progress text appeared while it worked. Its 20.092 s and 53.847 s measurements include gaps between tool calls; they are upper bounds, not two separate waits to add together. The 49 ms Explain “usable ratings” label in raw data is incorrect: ratings were visible while **Checking your answer…** still showed. The later 5 ms poll occurred after grading finished. Neither measures total grading latency.

The drag helper includes 100 ms of deliberate geometry settling, and the 370 ms initial phone-book double-tap measurement includes a deliberate 300 ms wait. Their full endpoint values are preserved but must not be read as app response delay. The failed 30-second expectations for Add/Reimport, a hidden outline action, and the 40-pixel return tolerance were driver mistakes, not learner waits.

## Limits and cleanup

- The original VTT supplies timestamped transcript text without a playable video. Seed entries labeled YouTube contained synthetic untimestamped prose; they were not used to claim video-player coverage. Live video import and playback-linked highlights remain untested.
- The phone’s direct SQLite link failed visibly. Importing the Mac’s saved `source.html` allowed the same-content reading test. This does not establish a native iPhone network defect or successful sync.
- A Day 2 transcript note was absent on Day 4 after the driver closed its browser context immediately following Enter. The final annotation write had not appeared in the captured requests. This abrupt automation shutdown is not evidence of native app data loss. Ordinary in-app navigation on Day 4 retained a newly saved note; the context-close case was not reproduced twice and is not a finding. The note was replaced through the app and its final value is in the Day 4 audit.
- Highlight-note failure was injected once as a recovery check; no new defect is claimed from it. Native OS selection handles, touch-edge resizing and hardware keyboard behavior were not exercised.
- One active context and one page at a time; Mac closed before phone, phone closed before returning to Mac. All tester pages/contexts were closed and the client disconnected. Supplied servers were neither started nor stopped.
- Only `codex-out/highlighter/` was authored. Library writes came through the app. No source changes, findings-registry edits, commits, pushes, live library access or installed-app changes. Final tracked Git status was clean. Inspected checkout HEAD: `af915609a82799ab1092c57084a0cece75fc5e33`; the served build’s hash was not independently identified.
