# Scholar — four-day Mac learning run

I studied across November 30–December 3, 2026, moving the page forward to 08:00 local each day without freezing its timers. I used the supplied release-CSP Mac app, real CLI bridge and real Codex AI, in one WebKit context at 1280×800 and 2× screenshots. The journeys covered four daily reviews, PDF/EPUB/slides import, navigation, selection, notes, recall, real AI feedback, finishing and reimport. Three new findings survived repeat checks; none caused lost highlights or blocked the daily loop. The fixture set does **not** contain a genuinely long textbook or one two-column research paper combining formulas, tables and figures. I used the largest applicable fixtures, supplemental PDF fixtures, and an explicitly synthetic long EPUB to cover those mechanics separately. I did not test iPhone, native clipboard contents, successful launch of an external original-file app, a missed day, an exhausted new-exercise allowance or a bonus lap. Reading time was not isolated from automation overhead, so this is four compressed study days, not four measured 10–60 minute sessions.

## Findings, most costly first

### 1. EPUB navigation links arrive as inert text — S2, Mac

The book tells me to “Begin Reading,” but its original navigation no longer works. I have to find the destination using the outline instead.

1. From a fresh Mac page, add `packages/core/test/fixtures/intake/files/front-matter.epub` through Add.
2. Open **The Slow Lamp** and expand **Front matter**.
3. Try **Begin Reading** or **A Note About the Author**.
4. Reopen the book; use Source actions → Reimport, expand Front matter and try again.

**Expected:** valid links within the EPUB take me to their retained destinations, opening a folded destination if necessary. **Actual:** they are plain paragraphs, with no link or navigation action. The original archive contains `prologue.xhtml` and `author.xhtml` and links to them; the imported text retains the words but discards the targets. This was present before and after reimport, **2/2 checks** of the same book. The scope observed is its front-matter navigation, not every possible EPUB link.

**Evidence:** [before reimport](d3-dead-internal-link.png), [after reimport](d3-links-after-reimport.png), `day3-files.json`. **Suspected cause:** `packages/core/src/ingest/markdown.ts:38–41` deliberately replaces every non-HTTP anchor with its contents; `packages/core/src/ingest/epub.ts:187` uses that conversion. F649’s front-matter folding works; this is the loss of the links inside it.

### 2. A fast exit after Find loses the new reading position — S3, Mac

After a quick navigation interruption, Continue reading can return me hundreds of paragraphs away. Normal settled scrolling restored correctly the next day.

1. From a fresh page, import the supplied [long-study.epub](long-study.epub) if needed and open **Scholar Long Study Companion**.
2. Find `Study observation 2-380`, close Find and pause long enough to establish an old reading position.
3. Find `Study observation 1-120.`, press Escape and immediately press Home, without waiting for the scroll-save delay.
4. Open the book from Continue reading. Repeat with `Study observation 2-200.`.

**Expected:** reopening keeps the position visible when I leave. **Actual:** both opens returned near observations **2-375/376**, although the visible text before leaving was **1-118/119** and **2-198/199**, respectively. Home actions completed in **68 and 55 ms**. **2/2 rapid-departure repeats** on Day 4, following a similar Day 1 → Day 2 surprise. A **600 ms pause control passed**. This is a narrow rapid-interruption case; I am not claiming that ordinary reading progress is generally broken.

**Evidence:** [numeric before/after records](position-repeat.json), [first return](d4-position-1.png), [second return](d4-position-2.png), [settled control before](d4-position-settled-before.png), [settled control after](d4-position-settled-after.png), and the bounded [reproduction script](position-repeat.cjs). **Suspected cause:** `apps/desktop/src/Reader.tsx:3046–3062` saves the position after a 150 ms debounce and returns without saving if the reader has already unmounted. This differs from F969’s position after parked text is laid out.

### 3. Chapter recall writes a Markdown escape into the visible note title — S3, Mac

A saved study note looks as though I mistyped its chapter name, requiring cleanup whenever I reuse the note.

1. From a fresh page, add [long-study.epub](long-study.epub) and open it.
2. At the end of chapter **1. Forgetting**, open its chapter-recall sign.
3. Write the recall and choose Done.
4. Open Source note; leave and reopen the book.

**Expected:** the generated note heading reads **1. Forgetting**, matching the rendered chapter. **Actual:** it visibly reads **1\. Forgetting**. It remains in `notes.md` and on reopening. **2/2 observations**, creation on Day 2 and reopen on Day 3; the recall text and feedback themselves are intact.

**Evidence:** [Day 2 saved recall](d2-recall-saved.png), [Day 3 reopened note](d3-chapter-heading-repeat.png), long book `notes.md` in `day3-files.json`. **Suspected cause:** `apps/desktop/src/Margin.tsx:18,49` takes the raw Markdown heading with its escape and only normalizes whitespace before using it as the recall title. The editor then preserves that literal backslash in the generated heading.

## Known rows and related residuals

- **F956, still open:** early Find said **Not found** for a phrase already present in the long book’s file, through the **359 ms** sample; the match appeared at **463 ms** as drawing completed. [Day 3 samples](day3-early-find.json). The Day 4 control found it in **37 ms** because that text was already drawn. This was one failure and one successful control, not a new finding or a two-for-two regression. The screenshot named `d3-early-find.png` was overwritten by the Day 4 probe; use the JSON for the Day 3 evidence.
- **Related to F458/F862, PDF running-head cleanup:** the textbook still includes `2 Chapter 1Learning`, `3 Section 1.1Why Retrieval Works` and `Chapter 1 Learning 4` as body paragraphs, interrupting the prose. Seen on initial import and again after reimport, **2/2**. [Initial text](d1-textbook.png), [after reimport](d3-textbook-header-repeat.png). Fresh-page reproduction: add `files/textbook.pdf`, read through its section boundaries, then reimport. Expected running heads to stay out of the prose. This is a **S3 residual in the same bug family**, not proof that the exact publisher-stamp fixtures from those fixed rows regressed; the different head strings and four-page sample matter.
- **F1010 did not recur:** the textbook prequestion guess survived blur and appeared as the earlier answer in its finish quiz.
- **F969 did not recur in ordinary reading:** Day 2’s settled scroll and Day 3’s Continue reading both had `scrollTop=62086`, with observations 2-002/003 in view.
- A transient chapter-sign placement on Day 1 did not repeat after layout settled. An immediately visible finished-book row also did not survive the settled short-book control. Neither is promoted to a finding.

## Daily file and count checks

[Daily verification](daily-verification.json) is derived from the saved end-of-day Markdown/YAML/JSONL snapshots. Day 1–4 had **10, 13, 14, 14 active highlights**, including seven seeded ones; every saved exact quotation remained present in its source. The final rendered highlight ranges in [day4-painted.json](day4-painted.json) cover all seven new highlights, including the formula and both paragraphs. The formula’s DOM text repeats its accessible/rendered MathML forms; the file retains the intended `$$R = e^{- t / S}$$` quotation. No annotation drift was observed. Reimport also kept the textbook note, long-book note and chapter recall.

| Day | Deliberate review saved | Recorded active time | Next due from saved review | Session end record |
| --- | --- | ---: | --- | --- |
| Nov 30 | Testing effect, Good | 118,093 ms | Dec 15, 08:03:16 | 1 review, 1 kept, 1 rescued, +18 depth days |
| Dec 1 | Hypercorrection, Good | 24,363 ms | Dec 7, 08:00:48 | 1 review, 1 kept, 1 rescued, +5 depth days |
| Dec 2 | Illusion of competence, Good | 17,636 ms | Dec 20, 08:00:26 | 1 review, 1 kept, 1 rescued, +22 depth days |
| Dec 3 | Five workflow patterns, Again | 7,865 ms | Dec 4, 08:00:15 | 1 review, 0 kept, 0 rescued |

Times are America/Los_Angeles. All four recorded ratings are my chosen ratings. On Day 3 the AI suggested 4 while I chose 3, and the file correctly recorded both separately. The clock crossed days correctly; Home’s active milliseconds reset each morning and its week retained prior days. `packages/core/src/study.ts:142–145` sums recorded review time, capped at three minutes per answer. All four were below that cap. The visible whole-minute values are consistent with these small totals; Day 4’s receipt shows 0 min while Home shows <1 min. The long Day 1 answer dwell includes automation setup and should not be treated as 118 seconds of focused learning.

The seed already contains a Nov 30 afternoon finishing review, later than my first 08:00 session. I separated seed records from this run rather than calling that a day-clock defect. The morning `today` responses reported due counts of **5, 6, 12, 12**, and new-per-day stayed **10**. I verified the four rated exercises’ stored future due dates and the saved timestamps, but did not independently replay the entire queue or exhaust the daily new limit. No missed day was simulated.

Slides became `done` on Dec 1. The long book remained `reading` after its Dec 1 chapter recall and became `done` on Dec 3 after whole-book Finish. **The Slow Lamp** also became `done` on Dec 3. Their finish UI said new exercises start tomorrow; no finishing operation added a surprise learner rating. AI drafts and provenance are present in the final snapshot. This run did not continue to Dec 4 to verify those specific new exercises appearing.

## Where the minutes went

These are measured components, not an invented full time budget. Reading dwell, automation work and recovery time were not separately timed. AI command durations overlap reading and other actions, so the columns must not be added together.

| Day | Review recorded | Reading | Adding | Waiting measured | Lost / rework |
| --- | ---: | --- | --- | --- | --- |
| 1 | 1.97 min | Textbook, outline/back, quiz, long book, formula, table, footnote; duration unmeasured | Four-fixture batch not timed; companion 0.835 s | Quiz check 6.188 s; key points 22.123 s in background | Outline required code inspection; running heads interrupted prose; no lost-time total |
| 2 | 0.41 min | Chapter recall, code, Explain, front matter, slides; duration unmeasured | Three supplemental PDFs 3.869 s | Recall feedback 16.056 s; Explain 7.091 s; slide key points 43.167 s in background | Re-found reading location; navigated around dead EPUB links; no lost-time total |
| 3 | 0.29 min | Two-column paragraphs, table/formula, map, reimport; duration unmeasured | None | Grade 9.905 s total backend; early Find 0.463 s | Rechecked malformed chapter title and dead links; no lost-time total |
| 4 | 0.13 min | Retention checks and finishing two books; duration unmeasured | None | Short-book Finish 19.482 s; long-book Finish 0.235 s | Two fast-exit position losses; one injected note-save failure recovered via Retry; no lost-time total |

## Felt slow

The slowest measured operation was **43.167 s** for slide key-point preparation, followed by **22.123 s** for textbook key points, **19.482 s** from the short book’s Just mark done to Source finished, **16.056 s** for chapter-recall feedback, **9.905 s** for Explain grading, **7.091 s** for a selection explanation and **6.188 s** for quiz checking. The 43 s and 22 s jobs ran in the background; they are not evidence of 43 s or 22 s of blank UI. The pending-answer states appeared for the observed AI answers. The explanation and grading were consistent with the material; no plainly misleading AI answer was found.

**Every recorded action timing, slowest first:** [felt-slow.md](felt-slow.md). Raw data: [timings.jsonl](timings.jsonl), [command-times.jsonl](command-times.jsonl). These measure action-to-completion or bridge response, not first-paint acknowledgement. I did not install a universal 100 ms feedback probe, so the run cannot certify that every press acknowledged within 100 ms. No confirmed >1 s blank wait is claimed.

## What passed

- Eight sources imported through the app; no direct library writes were used. Originals were retained.
- Small PDF column order, PDF table/formula and the real map figure survived import; the map opened large and dismissed with Escape.
- The 12-column EPUB table scrolled to its final columns without expanding the reading column.
- Outline jump and Back to where you were worked; measured 414 ms and 35 ms respectively.
- Find reached a distant paragraph once available; ordinary next-day Continue reading restored the exact settled position.
- Footnote hover/open showed its note; front and back matter folded; the cover opened its image large. Cover click did not toggle the fold.
- Prequestion blur-save, textbook finish quiz and real feedback worked; the earlier guess remained visible.
- Chapter recall saved without finishing the whole book; whole-book and slide Finish persisted their different statuses correctly.
- Formula, prose and cross-paragraph highlights retained their intended quotations; notes and recall survived reimport and reopen.
- Source-note failure showed **Notes not saved**, the injected reason and **Try again**. The draft stayed available and retry survived reopening. [Failure](d4-note-failure.png), [recovered](d4-note-recovered.png).
- Copy-code control responded in 38 ms. Clipboard contents were not verified because the native clipboard call is mocked.
- PDF Original view loaded page 1 of 4 with an opening state. Native Open original was invoked, but launching Preview or another external app was not observable through this bridge.
- Four review ratings and end records persisted with the simulated dates; AI did not replace the learner’s rating.

## Scope and evidence notes

Fixture inputs: `files/textbook.pdf` (5,218 B), `files/paper.pdf` (18,946 B), `office/slides-table.pptx` (36,239 B), `files/front-matter.epub` (6,098 B), plus `files/columns.pdf`, `files/tables.pdf`, and the largest available PDF, `files/persian-wars-map.pdf` (162,457 B). The companion EPUB expands the repository’s written-for-Ore book fixture with 760 study paragraphs, checkpoints, a wide table and formula. It exercises long-text rendering but is not evidence about importing a real long scholarly textbook. The fixture paper and supplements split the requested paper hazards across sources.

The first three real-use rounds and existing findings were checked before the journeys. Pure visual taste and the explicitly excluded open rows were not promoted. Application source and library data were read only; all scripts, captures and this report live in `codex-out/scholar/`. No fixes, commits, installs or servers were made. The tester’s single context and connection were closed at the end.
