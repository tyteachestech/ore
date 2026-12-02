# Importer3 — six Mac days and two phone days

Used the supplied release builds in connected WebKit, advancing December 1–6 on Mac (December 5 was a missed study day) and December 1–2 on one continuing phone page. Added and read **14 short Mac sources**: paper, scan, code and slide PDFs; a PowerPoint deck; an EPUB; two notebooks; screenshot; chaptered MP3; subtitles; pasted and file Markdown; and an illustrated Word document. Tested a mixed batch, a partially failing batch, two cancellations, retry, duplicate addition, reimport, Finish, two real-AI Explain checks and two saved ratings. Read the EPUB and notebook independently on iPhone and finished the notebook without AI. **One new content finding, reproduced twice on each platform.** All 14 retained originals match their inputs byte for byte. Skipped live sites, video playback, speech-recognition accuracy, native iPhone sync/assets, large imports, diagram editing (none encountered), daily-limit saturation and bonus laps. These were compressed visits, not six full-length study sessions. Only this tester's output folder was written directly; library changes went through the app.

## Findings

### 1. A notebook's HTML result becomes a Python object name

**S2 · Mac and iPhone · Mac 2/2 visits; iPhone 2/2 visits.** Two independent imports of one fixture, followed by reopening on each platform; Mac also reimported between observations. The practical cost is checking a cell's result and finding technical placeholder text instead of the result the notebook contains. No original file was lost.

**From a fresh Mac page:**

1. Open **+ Add**. Paste the absolute path to `packages/core/test/fixtures/intake/files/math-table.ipynb`, then press Return. If already reading another source, open **Cooling, measured** from All sources.
2. Read the formula, numeric table and next Python cell, `HTML('<b>done</b>')`.
3. Open **Output** below that cell.
4. Choose **Source actions → Reimport**. Reopen the app and source, then open Output again.

**From a fresh phone page:**

1. Tap **+ → Choose a file or photo** and select the same notebook.
2. Tap **Cooling, measured** on Today, scroll below the table and open **Output**.
3. Advance to the next day, reload the same page, reopen the source and open Output again.

**Observed:** the output is `<IPython.core.display.HTML object>`. The original cell contains both `text/html: "<b>done</b>"` and that generic `text/plain` representation. The saved `doc.md` retains only the representation. Reimport says the notebook is already up to date and does not recover the rendered result. The final explanation, table and formulas remain intact.

**Expected:** preserve the readable **done** result in Ore's learning document. A Python object's generic representation is not an equivalent version of its displayed content.

**Evidence:** [Mac first observation](d4-notebook-output.png), [Mac after reimport/reload](d6-notebook-output-repeat.png), [phone independent import](phone-d1-notebook-output.png), [phone next-day repeat](phone-d2-notebook-repeat.png), [saved Mac audit](final-audit.json), [phone file audit](phone-audit.json). Mac and phone notebook bodies match exactly, **484 characters**, placing the loss in import rather than phone rendering.

**Suspected file:** `packages/core/src/ingest/notebook.ts:115–121`. HTML is converted only when no plain-text version exists or the HTML contains a table; otherwise the plain representation wins. `packages/core/test/intake.test.ts:840` explicitly expects this fixture's object representation, so the current test encodes this gap.

**Suggested fix:** when the plain version is only a generic display-object representation, convert the accompanying HTML into readable Markdown using the existing conversion path. Guard a non-table HTML result with both representations in saved-document and reader tests.

This is adjacent to **F672** (HTML-only results) and **F1094** (HTML tables with plain-text twins), not a recurrence of their exact cases. The table case worked here. No matching report of this non-table result case was found in the earlier rounds.

## UX misses

The unusable notebook Output is the repeatable UX miss and is grouped with its content cause above. No additional new, twice-confirmed UX miss is claimed.

The Day 3 ending said **“Goal met. I supervised.”** beside **1 of 10 minutes**. I had to read D60 to understand that exhausting due/new exercises counts as meeting the goal. This is a one-off interpretation cost, not a new bug: the saved receipt says `caught_up: true`, and the behavior is deliberate. If revisiting the wording, **“All caught up · today counts”** would explain this ending without changing the rule.

Both real Explain checks outlasted a comfortable wait, but the updated message explicitly said it was taking longer and that I could compare and rate myself. I did so. This is recorded as waiting cost, not a recurrence of F1136 or evidence that Ore caused the AI latency.

## Known rows seen come back

No confirmed recurrence of an exact fixed case. The notebook finding is the neighboring case described above. F1021's paper table, F1086's Markdown math, F1093/F1094's notebook math/table and F1152's notebook authors passed. F739's date forwarding matched captures, Finish and reviews. The named open exclusions were not refiled.

## Content checks against originals

[Final audit](final-audit.json) records metadata, headings, retained-file hashes and review/session records. [PDF comparison](pdf-comparison.json) checks every nontrivial extracted text chunk of the paper, code PDF and three slide pages against saved Markdown after removing formatting: **none missing**. This is a coverage check, not a typography score. The scan has no text layer; its two OCR sentences match the supplied screenshot/scan fixture expectation.

| Source / input | Result |
| --- | --- |
| Retrieval practice · `paper.pdf` | All page text, three headings, bullets, and Method/Effect size table retained after background processing; values 0.61 and 0.13. |
| How memory works · `deck.pptx` | Encoding, Storage and Retrieval in order; nested bullets and both speaker notes retained. No person/date supplied by the fixture. |
| The testing effect · `scan.pdf` | Both sentences read; saved Key point and recall; finished December 1; real exercises subsequently drafted. |
| A Small Book of Remembering · `book.epub` | Both authors, March 1 2024, both chapters, curve image, table, Python code, closing line and notes retained. Mac image loaded; phone text/structure matched. |
| Cooling, measured · `math-table.ipynb` | Both authors, two rendered formulas, prices/code, numeric table and final sentence retained. HTML output gap above. Personal source note survived reimport/reopen. |
| The testing effect · `screenshot.png` | Original picture retained and displayed on Mac; heading and both OCR sentences retained. No invented author/date. |
| Plotting recall · `plot.ipynb` | Opening, code, text output and image asset retained in order. The fixture's image is a tiny test image; this does not certify a realistic chart's legibility. |
| lecture · `lecture.srt` | Both timed passages retained at 00:01 and 00:41. This is a standalone transcript, with no recording supplied. |
| Chaptered Audio Learning · `chaptered.mp3` | Tagged title/author, two chapter headings, 00:00/00:04 timed transcript and original MP3 retained. Played to 0:02 of 0:10 and paused. Transcript wording was not acoustically certified. |
| Learning field notes · pasted Markdown | Supplied title, author, date, both section headings, inline formula, currency, table, indented Python and final sentence retained; retained source matches the paste. |
| Encoding · generated `memory-slides.pdf` | All three landscape pages' text and headings retained. Generated from the supplied deck's slide text and correctly related speaker notes using [make-inputs.py](make-inputs.py); not a PDF export from PowerPoint. Reimport completed. |
| Spacing in Code · `code.pdf` | All extracted text retained; indentation, examples, underscores and operators readable as code. |
| Memory models · `math-note.md` | Inline/display formulas rendered; $5/$10, shell variables, fenced code and final line preserved. |
| Forgetting curve · `figure.docx` | Opening paragraphs, figure and closing caption retained; Mac figure loaded. |

The EPUB's **1,043-character** body and notebook's **484-character** body exactly match across Mac and phone. The phone's EPUB image exists in IndexedDB but did not display: this browser harness serves `/library-file` from the unchanged disk seed, not newly added IndexedDB assets (`apps/desktop/vite.config.ts:115`). This known round-14 limitation is excluded from findings; native phone image/sync behavior remains unverified.

## Batches, cancellation and refusals

- EPUB + notebook + screenshot saved all three in one selection.
- Plot notebook + incomplete EPUB + subtitles saved the two valid sources, named the EPUB's unresolved chapter, suggested a fresh copy and retained only that file's path for retry.
- Adding the EPUB again reopened its existing source; source count did not increase.
- Cancelled MP3 addition retained its input; retry imported one complete recording. The first attempt was stopped before a confirmed source receipt; no claim is made about an intermediate on-disk snapshot that was not captured.
- Cancelled a three-file batch with a 2,000 ms `add` response delay. All three paths remained; the subsequent audit found none of those sources. Next-day retry saved all three.
- Locked PDF, empty HTML, damaged Word ZIP and incomplete EPUB were refused with appropriate next steps and no source folders. The incomplete EPUB was observed twice, including the partial batch.
- No failed-write or external-file-edit experiment was needed for the confirmed finding. No direct library mutation was used.

## Saved days, ratings and endings

Capture dates give cumulative Mac source counts **3, 6, 9, 14, 14, 14**. The Day 2 audit file was read after the Day 3 batch had begun; use the final audit's `captured_at` values for day boundaries, not that snapshot's filename.

| Mac day | Ratings / credited review time | Saved next due | Ending |
| --- | --- | --- | --- |
| 1–2 | 0 / 0 | Drafts only | No review ending |
| 3 · Dec 3 | 1 Good / 82,625 ms | Dec 5, 08:03:22 Pacific | 1 memory kept, +2 days; 1 minute displayed; caught up |
| 4–5 | 0 / 0 | Dec 5 exercise remained scheduled | Day 5 missed; no penalty or fabricated rating |
| 6 · Dec 6 | 1 Good / 76,132 ms | Dec 16, 08:01:24 Pacific | Saved receipt: 1 kept, +12 days; screen capture caught animation before final figures |

The previously due exercise came back on Day 6 after the missed day. Both ratings are the learner's Good, with the typed answers and confidence 3 saved; AI was still checking when I rated. Three real exercise files carry Codex/model/prompt provenance. The scan's recall feedback and initial enrichment also carry provenance. Review time includes the AI wait; `review-session.ts:436` starts the per-exercise clock and pauses it while away/in a source, and `study.ts:142–145` caps each credited review at three minutes. Neither saved duration reached that cap. No new-exercise cap was reached.

The phone saved the notebook Done and its **109-character recall** on December 2. Review this source explained that the Mac drafts exercises. Its audit has two empty session receipts from that attempt, zero ratings and zero credited time; no phone review success is claimed. Phone writes were read from IndexedDB, not represented as reaching its on-disk seed.

## Where the minutes went

Measured components only. Reading/composition and diagnostic work were not continuously timed. Waiting overlaps review/addition and must not be added again as exclusive time. Automation selector mistakes and terminal recovery are excluded from learner cost.

| Day | Review credited | Reading | Adding / reimporting measured | Waiting | Lost / repeated effort |
| --- | ---: | --- | ---: | --- | --- |
| Mac 1 | 0 | Paper, deck, scan; Key point, recall, Finish; unmetered | 2.599 s, deck duration unavailable | Recall feedback still pending at 19.640 s | None confirmed |
| Mac 2 | 0 | EPUB, notebook, image; unmetered | 1.589 s including duplicate | Included in adding; initial AI work continued in background | None confirmed |
| Mac 3 | 1:22.625 | Plot, transcript, audio; unmetered | MP3 retry 1.292 s; partial-batch completion unmetered | Grade still pending at 57.499 s | Invalid EPUB required a correction; cancellation retained inputs |
| Mac 4 | 0 | Markdown, PDF slides/code, Word figure; notebook result; unmetered | 5.009 s plus PDF reimport's 0.817 s bridge call | Refusals total 2.245 s | Opened Output but had to inspect original notebook to understand missing result |
| Mac 5 | 0 | No study | 0 | 0 | None |
| Mac 6 | 1:16.132 | Reopened notebook and personal note; unmetered | 0 | Grade still pending at 45 s | Same unresolved result after reimport/reload |
| Phone 1 | 0 | Notebook and EPUB through their endings/notes; unmetered | 0.103 s to import sheets closing | Native asset rendering unverified | Output exposes same placeholder; EPUB image harness limitation |
| Phone 2 | 0 | Notebook repeat, recall, Finish; unmetered | 0 | No AI runs here | Same notebook result gap |

## Felt slow

All valid recorded intervals, slowest first. Unless marked otherwise these use `performance.now()` around the action. Add durations end when the Add sheet closes; the paper/PDF-slide observations also waited for the reader. Other imports can leave the existing reader open by design. None of these intervals alone proves an unacknowledged press for 100 ms. Sampled long operations showed working text; no twice-confirmed blank wait over one second is claimed.

| Day / platform | Action | Interval |
| --- | --- | ---: |
| 3 Mac | Explain check still pending at observation | ≥57,499 ms |
| 6 Mac | Explain check still pending at timeout | ≥45,000 ms |
| 1 Mac | Recall feedback still pending at observation | ≥19,640 ms |
| 4 Mac | PDF slide import | 1,834 ms |
| 1 Mac | Paper import | 1,807 ms |
| 4 Mac | Retry three-file batch | 1,799 ms |
| 2 Mac | EPUB/notebook/image batch | 1,298 ms |
| 3 Mac | MP3 retry | 1,292 ms |
| 4 Mac | Locked PDF refusal | 1,291 ms |
| 4 Mac | PDF reimport, bridge's measured call | 817 ms |
| 4 Mac | Pasted Markdown | 799 ms |
| 1 Mac | Scan import receipt | 792 ms |
| 4 Mac | Notebook reimport to up-to-date message | 577 ms |
| 4 Mac | Damaged Word refusal | 387 ms |
| 4 Mac | Incomplete EPUB refusal | 304 ms |
| 2 Mac | Duplicate EPUB receipt | 291 ms |
| 4 Mac | Empty HTML refusal | 263 ms |
| 4 Mac | PDF reimport progress first observed, not completion | 250 ms |
| 1 Mac | Done scan to Finish panel closing | 211 ms |
| 1 Mac | Open saved scan | 206 ms |
| 1 phone | Notebook import to sheet closing | 60 ms |
| 3 Mac | Cancel button feedback, not settled idle | 48 ms |
| 1 phone | EPUB import to sheet closing | 43 ms |

Excluded measurements are explicitly corrected in [log.md](log.md): deck 10 ms waited on the old reader; mixed-batch 105 ms matched the input's filename rather than completion. Script timeouts on expired Show toasts, wrong action roles and a terminal line limit are driver errors, not product latency.

## What passed

- Fourteen source originals retained unchanged; refused inputs did not become sources.
- Paper table and scanned text survived; code PDF preserved indentation and operators.
- All original text chunks in the paper, code PDF and three PDF slide pages were found in saved content.
- EPUB metadata, chapters, notes, table, picture and code survived on Mac.
- Markdown and notebook formulas rendered while currency and code stayed literal.
- Mixed successful and partially failing batches retained useful recovery state.
- Cancelled batch retried successfully; duplicate EPUB created no second source.
- Notebook reimport preserved a personal note and source body.
- Mac Finish saved a Key point/recall and generated real exercises.
- Both chosen Good ratings, answers, due dates and saved session counts reconciled.
- Phone Finish saved recall and explained its Mac-only drafting boundary.
- Phone EPUB/notebook text matched Mac exactly across continuing-page reloads.

## Cleanup and limits

Owned pages and contexts were closed, the connected-browser client disconnected, and the driver exited. No server, watcher or extra browser was started or stopped. Tracked Git status remained clean. No fixes, commits or pushes were made. The finding's screenshots were visually inspected. Scripts, audits, log and report remain below the 200 KB limit, excluding screenshots and disposable inputs.
