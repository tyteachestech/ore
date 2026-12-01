# Importer: four days in Ore

Ran the Mac release page in the supplied shared WebKit browser, at 1280×800 and 2×, using only bridge 1774 and the importer scratch library. Advanced the page clock forward through November 30–December 3, 2026, at 08:00 Pacific, without freezing timers. Added six sources on each of the first three days; Day 4 added thirteen entries because it included the ten-file batch. Covered web, YouTube, podcast pages and direct audio, four kinds of PDF, EPUB, Word, PowerPoint, notebook, Markdown, screenshot, pasted text, unsupported/misnamed/empty files, duplicates, folder refusal, batch selection, cancellation, reload, reading, Finish, real AI feedback, four reviews, reimport, rename, archive and Undo. Read the working agreement, daily-session design, known findings and preceding five rounds. This was an import-focused simulation with brief review sessions, not four full-length learning sessions. No iPhone testing, full listening, full video playback, exhaustive document-page comparison, missed-day/new-exercise-limit saturation or bonus-lap test. Findings below come from [the friction log](log.md); no repository files were changed.

## Findings, ranked by learning cost

### 1. Podcast episode pages save only the description, silently omitting the episode

**S2 · Mac · 2/2 different episodes; first also reopened on Day 4.** The lesson itself is unavailable, despite a successful import. Recovering it requires visiting the original and finding a direct MP3 link.

1. From a fresh Mac page, open Add with ⌘N.
2. Add `https://podcasts.ox.ac.uk/learning-part-1-sleep-success`.
3. Read the resulting source. It consists of two short description paragraphs; there is no player or timed transcript.
4. Repeat with `https://podcasts.ox.ac.uk/learning-part-2-stimulating-learning`.
5. Compare either original episode page: it offers an audio recording. Reopen the saved source; it remains only the description.

**Expected:** bring in the recording and its timed transcript, or explain that the episode could not be imported and give a next step. **Actual:** both pages become successful `article` sources with approximately 400–550 characters, no retained audio and no missing-content warning. They even receive reading questions, making the incomplete source look ready to learn from. Times to the incomplete reader: **2,424 ms** and **2,453 ms**.

Control: adding the first episode's direct MP3 produced a retained `source.mp3`, `transcript.vtt`, 17 timestamped blocks and about 10.5K characters. Its player advanced to 0:02 of 9:23 and paused. This recovered import also survived a page reload during Adding. Audible output was not independently assessed.

Evidence: [first episode reopened](d4-podcast-first-repeat.png), [second episode](d3-podcast-repeat.png), [original episode page](podcast-original.png), [recovered audio and transcript](d4-audio-playing.png), [original URLs](original-checks.json), [saved records](final-audit.json).

Suspect: `packages/core/src/ingest/audio.ts:299–306`. Download links are accepted by this fallback only when an audio file has a same-stem video twin. These episode pages instead use an Oxford `data-url` player and an audio-only download. Related to F797's older missing-recording symptom, but outside its audio-plus-video test case; see known rows below. F987's speaker attribution limitation is not re-reported.

### 2. An interactive article loses its explanatory figures without saying so

**S2 · Mac · reproduced on Day 1, reopening on Day 3, and after reimport.** This cost repeated detours to the original because the prose describes a diagram the reader never shows.

1. From a fresh page, Add `https://ciechanow.ski/gps/`.
2. Read the early passage inviting you to drag the view of Earth and satellites.
3. Compare the original at that passage. It contains the teaching diagram; Ore proceeds to the next text without it or a missing-content notice.
4. Reload/reopen the source, then use its Reimport action. The omission remains; reimport reports it is already up to date.

**Expected:** retain a useful representation of an essential teaching figure, or explicitly identify the missing content and provide a clear way to use the original. Full embedded interaction is not required for this finding. **Actual:** the article looks complete while its prose refers to absent views. The original rendered 62 canvas elements during inspection. Ore retained 11 static images, so this is specifically the interactive figures, not all pictures. Initial import **1,813 ms**; reimport **1,059 ms**.

Evidence: [first read](d1-gps.png), [repeat read](d3-gps-repeat.png), [after reimport](d3-gps-reimport.png), [original diagram](gps-original.png). These are repeated reads of the same saved import, not two independent imports.

Suspect: the static extraction path in `packages/core/src/ingest/web.ts`, followed by `packages/core/src/ingest/markdown.ts:11` removing scripts/SVG, has no useful fallback for this page's script-built diagrams. This is a probable gap, not a proved single-line cause. The missing-content behavior conflicts with the whole-source promise in D122/D96.

### 3. Pasting a ZIP's file path creates a bogus source containing just that path

**S2 · Mac · 2/2 different paths; second attempt after reload.** Two misleading entries remain in the library, while the intended lessons never arrive through that route.

1. Use `lessons.zip` in this output folder, or make a ZIP containing Markdown files.
2. From a fresh Mac page, open Add and paste the ZIP's absolute local path. Press Enter.
3. Open the resulting source: its title and body are the path, not the files inside the archive.
4. Reload and repeat with another path, as tested with `lessons-again.zip`.
5. As a control, drag the same ZIP onto the window. That route correctly refuses an unsupported file.

**Expected:** identify an existing local file and either import it or refuse it with a next step, such as unpacking and selecting the files. ZIP support itself is not required. **Actual:** the pasted-path route treats the path as literal note text, reports success and stores a `source.md`. Both bogus entries also acquire AI questions, despite the reader containing only a path. It does not warn that the archive contents were not imported. Times: **664 ms**, **602 ms**; the correct drag refusal took **302 ms**.

Evidence: [first bogus source](d3-zip-refusal.png) (the screenshot filename was chosen before the result was known), [second bogus source](d3-zip-repeat.png), [correct drag refusal](d4-zip-drop.png), [saved records](final-audit.json).

Suspect: `apps/desktop/src/paste.ts:4,24,39`. The supported-extension expression recognizes file paths only for its allowlist. ZIP is absent, so an absolute ZIP path falls through to text. This differs from F488's previously fixed file-picker-plus-typed-note case.

## Known rows and regressions

- **F797:** the broad symptom—an Oxford podcast becoming a blurb—was observed again. The tested audio-only pages lack the video twin required by the current fix. Treat finding 1 as an uncovered variant of that row, not proof that its existing audio-plus-video case regressed.
- **F904 / F987:** related podcast detection/metadata history. No new claim about their exact fixed cases or the known missing speaker.
- **F1021:** the paper's table appeared after richer reading and stayed on reimport. No reproduced table regression. Inline formula limitations already recorded in F148 are excluded.
- **F739:** moved-day reviews saved at the moved day, with matching due dates. No reproduced clock regression.
- **F283:** no new partial-source folder was found after cancellation or the reload journey; the seed's pre-existing untitled folder is excluded.
- No confirmed recurrence of the other specifically excluded open rows. Pure appearance preferences are omitted.

## Four days and saved state

The library ended with **37 sources: 6 seeded + 31 new entries**, including the two bogus ZIP-path entries. Counts at each day's audit were **12, 18, 24, 37**. The new entries comprise 29 actual content sources and the two path-only notes. Day 4's duplicate article, empty file, dropped ZIP and dropped folder did not add sources. Cancellation did not add an audio source; the later reload journey did.

| Day | Import/read focus | Saved review | Due after rating, Pacific | End-screen check |
|---|---|---|---|---|
| 1 · Nov 30 | GPS, Julia Evans article, YouTube, Markdown, pasted note, Oxford episode | Again; 14,396 ms | Dec 1, 08:07:05 | 1 miss, 0 kept; 0 whole minutes |
| 2 · Dec 1 | Paper/table/formula, slides PDF, scanned text PDF, 300-page PDF, Word, notebook | Good; 25,640 ms | Dec 3, 08:03:37 | 1 kept, +2 days; 0 whole minutes |
| 3 · Dec 2 | EPUB, PowerPoint, screenshot, second podcast, two ZIP paths; misnamed file refusal | Again; 705 ms | Dec 3, 08:02:59 | 1 miss, 0 kept; 0 whole minutes |
| 4 · Dec 3 | Audio reload recovery, folder/ten-file batch, second EPUB, duplicate/empty/ZIP, failure/retry | Good; 69,678 ms | Dec 5, 08:05:37 | 1 kept, +2 days; Home 1 of 10 min |

The 705 ms review was a rapid interaction check, not meaningful study. Day 2's 74 ms Check measurement is only time to rating controls: AI was still pending when Good was chosen. Day 4 waited for real feedback before manual Good; feedback covered all three answer points. No AI-selected rating is claimed. Seed review/session records are excluded from these four newly observed reviews.

The minute logic in `apps/desktop/src/review-session.ts:436–460` excludes hidden/aside time; `packages/core/src/sessions.ts:249` caps recorded active time per review; `apps/desktop/src/Lap.tsx:12–16` uses today's accumulated minutes. The four recorded review durations agree with the observed whole-minute counts. They do not measure all reading/import time.

Evidence: [Day 1](d1-final.json), [Day 2](d2-final.json), [Day 3](d3-final.json), [final audit](final-audit.json), [Day 4 Home](d4-final-home.png).

## What passed

- Julia Evans article retained its title, author, publication date, headings and ending; the duplicate reopened the existing item.
- YouTube retained the Josh Kaufman/TEDx title, channel, 2013-03-14 date, chapters and timed transcript; full playback was not assessed.
- Markdown retained Nora Field, its date, headings, table, displayed math and fenced Python; pasted text retained its wording.
- The paper retained title/author, start/end and its numeric table after richer reading; simple formula text remained readable. This is not validation of arbitrary scientific math.
- Slides PDF retained both slides' text. The scan and screenshot retained their teaching text. These were small synthetic examples, not OCR accuracy benchmarks.
- The 300-page PDF opened basic text in 962 ms; canonical Markdown retained 300 page markers and Observation 001 through 300. The repeated fixture does not test a textbook's complexity. Full richer-rendering completion and every page's layout were not verified.
- Word retained title/author, headings, list/table and ending. PowerPoint retained three slide titles, speaker notes and an Original view.
- Notebook retained Markdown, code and array output. Signs and Lines EPUB retained its table, image and poem line breaks. Night Garden contains tiny fixture images, so its apparent blankness is not reported as an importer bug.
- Nine retained originals matched their input SHA-256 hashes exactly: Markdown, paper, slides PDF, 300-page PDF, Word, PowerPoint, notebook and both EPUBs. See [original integrity](original-integrity.json).
- All ten Markdown files selected together arrived once; the first and last opened correctly. Folder drag supplied a next step: open it and add the files inside.
- Wrong-extension PDF and empty text were refused with explanations; the failed HTTP link showed an error. No failed-file source was created.
- Cancel during direct-audio Adding retained the input and left no new partial source. Reload 800 ms into a later audio import still allowed completion with original audio and transcript.
- Paper highlight survived reopening/reimport; deleting it through Collected and pressing ⌘Z restored the same ID and exact phrase. A temporary Markdown selection dismissed with Escape is not counted as a saved highlight.
- Deliberate article rename, menu Archive and ⌘Z restored the renamed source. Permanent source deletion was not offered/tested; actual delete/Undo coverage was the highlight.
- Finish was exercised through recall/questions/feedback on Markdown and the shorter completion route on Word and lesson 10. Those three finished sources produced nine exercises, all about their source, with Codex/model/prompt provenance. Other imported sources' pre-reading questions were inspected; full review exercise generation was not forced for every unfinished source.
- Injected Add failure displayed its reason and kept the full note. Clearing the hook and retrying saved it without retyping.

## Where the minutes went

These are measured lower bounds, not a reconstruction of human attention. Reading and troubleshooting were not continuously timed. Import waiting overlaps the Adding column; AI waiting overlaps review/Finish. Do not sum columns as exclusive time. The original MP3 recovery and Word drag lack valid complete latency intervals and are omitted from totals.

| Day | Review, recorded min | Reading | Adding, measured min | Additional AI waiting, min | Lost |
|---|---:|---|---:|---:|---|
| 1 | 0.240 | Not continuously timed | 0.224 | 0.145 (observed upper bound) | Events below; not timed |
| 2 | 0.427 | Not continuously timed | 0.114 | Not separately measured | Events below; not timed |
| 3 | 0.012 | Not continuously timed | 0.159 | Not separately measured | Events below; not timed |
| 4 | 1.161 | Not continuously timed | 0.215 | 0.212 | Events below; not timed |


“Lost” time was not clocked: Day 1 and Day 3 required original-site comparisons because figures/audio were missing; Day 3 created two bogus sources; Day 4 required a route search for highlight deletion. Those costs are retained as events rather than invented minutes. The command palette offered Ask for a filled URL, so the journey switched to Add; native clipboard behavior was not established, and this is not promoted to a confirmed defect.

## Felt slow

All valid instrumented action waits below are ordered slowest first, with the separately labelled Finish observation included for comparison. `performance.now()` surrounds the action and result wait. Add checks sampled early feedback after about 120 ms, usually “Adding…” with Cancel; they do not prove the first response arrived within 100 ms. No over-one-second blank wait was confirmed. Initial readable text is distinct from later PDF enrichment or AI generation.

| Day | Action | Wait | Feedback/result |
|---|---|---:|---|
| 4 | D4 real Explain grading | 12,709 ms | Checking answer → feedback |
| 4 | D4 ten files via picker | 8,877 ms | Adding / result shown |
| 1 | Finish AI feedback (observed upper bound) | 8,722 ms | Checking answer shown; interval spans tool calls |
| 1 | add watch?v=5MgBikgcWnY | 6,954 ms | Adding / result shown |
| 3 | add learning-part-2-stimulating-learning | 2,453 ms | Adding / result shown |
| 1 | add learning-part-1-sleep-success | 2,424 ms | Adding / result shown |
| 2 | add paper.pdf | 2,232 ms | Adding / result shown |
| 3 | add wrong-extension.pdf | 2,044 ms | Adding → error; input retained |
| 4 | add table-book.epub | 1,996 ms | Adding / result shown |
| 1 | D1 illustrated article add | 1,813 ms | Adding / result shown |
| 3 | add recall-screenshot.png | 1,771 ms | Adding / result shown |
| 2 | add scan.pdf | 1,715 ms | Adding / result shown |
| 1 | Julia Evans article | 1,442 ms | Adding / result shown |
| 2 | D2 slides via file picker | 1,304 ms | Adding / result shown |
| 3 | add deck.pptx | 1,065 ms | Adding / result shown |
| 3 | D3 GPS reimport | 1,059 ms | Reimport → already up to date |
| 4 | D4 paper reimport | 1,040 ms | Reimport → already up to date |
| 2 | add manual-300.pdf | 962 ms | Adding / result shown |
| 3 | add picture-book.epub | 952 ms | Adding / result shown |
| 4 | D4 folder drop refusal | 798 ms | Action → explanatory refusal |
| 4 | D4 retry failed Add | 797 ms | Adding / result shown |
| 3 | add lessons.zip | 664 ms | Adding / result shown |
| 2 | add numpy.ipynb | 639 ms | Adding / result shown |
| 3 | add lessons-again.zip | 602 ms | Adding / result shown |
| 4 | Duplicate Julia Evans article | 548 ms | Adding / result shown |
| 4 | add empty.txt | 449 ms | Adding → error; input retained |
| 1 | add field-notes.md | 426 ms | Adding / result shown |
| 1 | add Spacing practice | 388 ms | Adding / result shown |
| 4 | D4 zip drop refusal | 302 ms | Action → explanatory refusal |
| 4 | add Evening retrieval note | 253 ms | Adding → error; input retained |
| 1 | D1 Finish Continue | 209 ms | Finish flow advanced |
| 1 | D1 Again rating | 203 ms | Rating → end screen |
| 2 | D2 Check to rating controls (AI still pending) | 74 ms | Rating controls only; AI pending |
| 3 | D3 Cancel audio import | 52 ms | Cancel state changed; input retained |


Additional observations: Finish's real AI feedback was observed after **8,722 ms**, with “Checking your answer” shown; that interval spans tool calls, so it is an upper-bound observation rather than a clean action timer. Command-palette inspection occurred at **700 ms**; Cancel was pressed about **700 ms** into its import; the reload occurred at **800 ms**. Those are observation/action offsets, not completion latencies. The MP3's total recovery duration was not measured.

Excluded timing: the guessed `what-probability` URL returned a real HTTP error, but a harness wait for the wrong success condition expired at **60,143 ms**. That is not a 60-second product latency. Selector timeouts, the first reimport's wrong completion assertion, a truncated controller command and an immediate rename/archive/Undo sequence were also excluded. The deliberate retests supply the pass/failure evidence above.

## Reproduction notes and limits

Use the supplied shared WebKit endpoint and init the Mac page with bridge 1774 before `apps/desktop/scripts/mock/tauri.js`; do not launch a browser/server. `control.cjs` and `helpers.js` document the interaction harness. Test inputs and generators are in this folder; the large PDF is retained compressed, and the scan can be regenerated. The saved snapshots are compact inventories, not library dumps. All four days used one context and at most two pages; the temporary original-site page and then the test context were closed. No shared server was stopped.

The report does not establish whether every missing publisher date could be recovered, whether all 300 pages finished optional richer reading, or whether every unfinished source would produce good final review exercises. Metadata omissions already covered by known rows are not presented as new findings. Measurements include bridge and current shared-machine load; they are observed user waits, not isolated importer benchmarks.
