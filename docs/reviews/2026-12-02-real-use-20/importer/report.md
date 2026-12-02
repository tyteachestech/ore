# Importer — five Mac days

Used the supplied release Mac app in connected WebKit at 1280×800, with 2× screenshots, across December 3–7, 2026. Added **25 sources: five saved HTML articles, five PDFs, five EPUBs, five real YouTube links, and five pasted Markdown lessons with tables**. Each day began with a short review; then I imported, read and made table exercises before real classification finished. Covered source filing/refiling, question editing, skill exercise lists and review, reopening, a failed exercise write and recovery, and two delayed writes. **Two new bugs reproduced twice; no confirmed recurrence of a fixed row.** These were compressed visits, not five full-length study sessions. Skipped phone, native video playback, tutor/Finish quizzes, diagrams (none encountered), daily-limit saturation and bonus laps. Standalone handwritten exercise creation could not be tested through the available UI; its deliberate scope and the resulting friction are below. No live source attempted was unreachable. [Friction log](log.md) · [timings](felt-slow.md).

## Findings

### 1. A second table cannot make its own exercise when its labels match the first table

**S2 · Mac · 2/2 independent sources, on Days 3 and 4.** This blocked learning the second workshop's rubric. The source imported intact; the missing exercise is an exercise-creation defect, not lost source content.

1. From a fresh Mac page, use **+ Add** to paste [day3.md](inputs/day3.md), including both tables. Do not preselect a skill.
2. In the first table, right-click **Unaided explanation 3** and choose **Make an exercise of this cell**. Wait for **Exercise made**.
3. Scroll to **A different workshop: demonstrations**. Right-click **Independent demonstration** in the second table and choose the same action.
4. Repeat from a fresh page with [day4.md](inputs/day4.md): create **Unaided explanation 4**, then try **Correct assembly** in **Practical workshop**.

**Actual:** the second action says **“Couldn’t make the exercise: that cell already has an exercise.”** Both tables happen to use row **Recall** and column **Evidence**, but they contain different answers. Each source has only its first exercise on disk. The two refusals completed in **458 ms and 427 ms**. No delay or failure hook was used.

**Expected:** each distinct table cell can produce its own exercise. The second table must not be mistaken for the first.

**Evidence:** [Day 3 refusal](d3-second-table-refused.png), [Day 4 independent repeat](d4-second-table-refused.png), inputs above, and [saved source/exercise metadata](audit.json). The audit identifies both sources by their titles and canonical paths.

**Suspected cause:** `packages/core/src/cell.ts:29–31` identifies a cell only by its row and column names across the whole source. `apps/desktop/src/Reader.tsx:443–447` sends no table identity. This is a neighboring case to F1189; its exact “rewording permits a duplicate” case is not being reported as a regression.

**Suggested fix:** carry a stable table/cell identity from the reader into the saved exercise, and use it for duplicate detection. Include the table's section or caption in the question so equal labels in different tables remain understandable during review.

### 2. Making a table exercise gives no progress feedback during a slow save

**S3 · Mac · 2/2 cells, with reload before the second trial.** The save succeeds, but the learner has no indication that it is still working and can reasonably repeat the action.

1. From a fresh Mac page, add [day5.md](inputs/day5.md), or reopen **Workshop practice day 5** if already added.
2. Set the documented hook `window.__ORE_SLOW = { card: 1500 }` to delay the command's response.
3. Right-click **New example**, choose **Make an exercise of this cell**, and inspect the page after about one second.
4. Clear the hook, reload, reopen the source, set the hook again, and repeat on **Before feedback**.

**Actual:** the menu closes, but there is no making/saving message or pending indicator at **1,050 ms after the press**. **Exercise made** eventually appears. Measured completion was **1,988 ms and 2,028 ms**, including screenshot probes and the injected 1,500 ms response delay. These are controlled wait-state checks, not claims of natural two-second save latency. A natural creation on Day 3 took 1,083 ms, but its intermediate state was not captured.

**Expected:** acknowledge the pending operation, then replace that indication with success or failure.

**Evidence:** [first pending save](d5-slow-cell-first.png), [second after reload](d5-slow-cell-second.png), [first probe script](wait-check.cjs), [second probe script](wait-check2.cjs), and [log](log.md). Both completed exercises exist in [audit.json](audit.json).

**Suspected cause:** `apps/desktop/src/Reader.tsx:441–450` awaits `card cell` before either notification; it has no visible pending state.

**Suggested fix:** show a brief **Making exercise…** state while the write is outstanding and prevent repeating that cell's action until it settles. Replace it with the existing success/error notification.

## UX misses

### The table question loses the context that made the answer specific

**Where:** Day 5, Learning skill review. **Recall · Evidence?** showed Teaching/Learning, but no source or workshop heading. Several imported lessons now had that same question with different answers. I had to reveal the answer to identify which rubric was intended; the answer was the first day's **Unprompted explanation**. This is one logged confusion event, not a separately claimed twice-reproduced bug. [Question](d5-ambiguous-table-question.png) · [reveal](d5-revealed-table.png).

**Expected/change:** retain the relevant section/table title in a generated table question. This supports the table-identity fix above and avoids requiring the learner to edit every generic question by hand. `packages/core/src/cell.ts:7` currently generates only row plus column.

### Writing a new exercise by hand has no visible route

**Where:** Source actions → Edit exercises, on Days 1 and 5. I expected to write the requested second exercise while prequestions were pending. The sheet offered only existing exercises and Close, and source actions offered no creation action. I read `Exercises.tsx` to distinguish a hidden control from an unavailable feature. [Day 5 sheet](d5-no-handwritten-create.png).

**Scope distinction:** D396 intentionally limits this sheet to rewording/retiring; it explicitly leaves creation for a future decision. This is a task/workflow gap, not a regression or a rule violation. On Day 2 I manually rewrote an early table question instead, which tests an edited cell, **not a standalone handwritten exercise**.

**Suggested change:** if hand-authored exercises are part of the intended everyday workflow, revisit D396 for one scoped creation action. Otherwise the test requirement should identify the supported UI route; I did not bypass the app with a CLI or direct file write.

## Known rows and the requested retest

**No fixed row was confirmed to recur.** The named open exclusions were not refiled.

- **F1192 passed for five early table exercises.** Each was created before its source's `enriched_at`; each received Teaching and Learning after classification. Day 2's edited question also inherited them before its later manual refile. [Audit](audit.json), [first pending source](d1-pending.png), [Day 2 early creation](d2-early-cell.png).
- The first exercise appeared in both **Teaching's** and **Learning's** Exercises sheets and entered Teaching review on Day 2, then Learning review on Day 5. [Teaching list](d2-teaching-exercises.png), [Learning list](d2-learning-exercises.png), [Teaching review](d2-skill-review-table.png), [Learning review](d5-ambiguous-table-question.png).
- The rewritten Day 2 exercise followed its source from Teaching + Learning to **Learning + AI**; both source and exercise metadata match. It appeared in AI's exercise list and AI review on Day 3. [List](d3-ai-exercises.png), [review](d3-refiled-review.png).
- **Standalone handwritten F1192 case remains untested**, for the UI limitation above. No claim that an edited cell fully substitutes for it.
- The settled paper PDF retained its table and learning controls: no observed F1021 recurrence. [Settled reader](d5-paper-settled.png).

## Import comparison against originals

[Content audit](content-audit.json) · [read-only comparison script](content-audit.cjs). All **20 supplied file/text originals match byte for byte**. Every pasted Markdown body is unchanged. The five YouTube sources retain their downloaded VTT; **all 1,651 caption cues** occur in the saved documents after whitespace/punctuation normalization, including first and last cues. This checks preservation of downloaded captions, not their accuracy against speech or completeness of visual teaching. I did not download an independent second copy of YouTube metadata.

The five authored HTML articles retain Morgan Lee, November 20, 2026, both section headings, table values, the two code lines, and opening/closing passages. The five pasted lessons retain their title, author/date, headings, complete tables and Python indentation; both extra tables on Days 3–4 are intact. Their source documents are not the cause of finding 1.

| Day | PDF comparison | EPUB comparison | YouTube imported |
|---|---|---|---|
| 1 | **Retrieval practice**: all substantive text, three headings, bullets, and 0.61/0.13 table retained after page processing. No original author/date supplied. | **A Small Book of Remembering**: both authors, March 1 2024, two chapters, table, Python, end line, image reference and both footnotes retained. | **But what is a neural network?**, 3Blue1Brown, Oct 5 2017; 13 headings. |
| 2 | **Chapter 1: Learning**: four headings, body, bullets and footnotes retained. Raw PDF-line mismatches are margin glossary terms/running headers deliberately removed; they are recorded in the audit, not counted as missing body text. | **Signs and Lines**: Ore Fixtures, table with its image, verse line breaks and final “Exit both.” retained. No date in original. | **Gradient descent, how neural networks learn**, 3Blue1Brown, Oct 16 2017; 12 headings. |
| 3 | **Spacing in Code**: extracted text, indentation, operators, prompt examples and closing paragraphs retained. | **Small Programs**: Ore Fixtures, Python indentation and literal HTML/comment code retained. No date in original. | **Backpropagation, intuitively**, 3Blue1Brown, Nov 3 2017; 5 headings. |
| 4 | **Three Habits of a Tidy Workshop**: Ines Okafor, heading, all three list items and closing paragraph retained; symbol bullets rendered as bullets. | **Halves**: Ore Fixtures, inline fraction, square-root expression, sum/inequality and last line retained as rendered math. No date in original. | **Transformers, the tech behind LLMs**, 3Blue1Brown, Apr 1 2024; 10 headings. |
| 5 | **Figures in a paper**: Ada Lovelace, all extracted text/captions and two figures retained. Both images loaded in the reader (400×240 and 400×200). | **Notes**: Ore Fixtures, Rivers heading, both sentences and the linked 1820 footnote retained. No date in original. | **Attention in transformers, step-by-step**, 3Blue1Brown, Apr 7 2024; 13 headings. |

The EPUB image fixtures are **1×1 placeholders**: loading and references passed, but these do not certify illustration legibility. The actual PDF figures were also inspected in the reader. YouTube's native player cannot start in this mock shell; it supplies a visible explanation and external link. No playback regression is claimed. No source-content loss was confirmed in this run.

## Saved days, due dates and endings

[Schedule verification](schedule-check.json) independently checks all **six ratings against ts-fsrs** with their applicable P1 retention: **zero state/due-date differences**. All five session end receipts have the same rating count as their saved reviews. Two exercises began their schedules on Days 2 and 3, each recording `finishing: true` once. No daily new-exercise limit was saturated.

- Day 1's seed Good: next due Dec 9; saved **13,657 ms** review time.
- Day 2: the Explain Good and first table Good saved **80,308 ms**. The table was due Dec 6 and was still available when reviewed Dec 7. The real Explain check took **26,846 ms** and recorded Codex/model/prompt provenance; my Good remained the rating.
- Day 3: the refiled, rewritten table Good saved **6,446 ms**, next due Dec 7.
- Day 4: a seed Again saved **77,907 ms**, next due Dec 7.
- Day 5: first table Again saved **42,997 ms**, next due Dec 8.

Home reset to zero at the next-day openings. Settled endings on Days 3–5 showed respectively **<1 minute / 1 memory kept**, **1 minute / 1 missed**, and **<1 minute / 1 missed**, matching saved time and ratings. Day 1–2 screenshots were captured before their ending animations settled, so their final visible counts are **not certified**; their saved receipts are checked. Final Day 5 Home remained **<1 of 10 min** after additions/reading. Review timing uses the visible exercise clock, excludes time away/reading opened from review, and caps each rating's credit at three minutes (`review-session.ts:434–466`, `study.ts:142–145`); no cap was reached here.

## Where the minutes went

Review is saved credit, including controller/thinking time while Review was visible; it is not a stopwatch of human study. Reading was not continuously timed. Adding is the sum of retained press-to-reader measurements, except Day 1's YouTube time is bridge-only and its pasted source was unmetered. Waiting overlaps adding/review, so columns must not be summed into a wall-clock session total.

| Day | Review / ratings | Reading | Adding | All retained timed intervals | Lost or extra work |
|---|---:|---|---:|---:|---|
| 1, Dec 3 | 0:13.657 / 1 | Four short sources and video excerpt; unmetered | ≥8.799 s, five sources | 9.735 s | Searched for handwritten creation; unmetered. |
| 2, Dec 4 | 1:20.308 / 2 | Reworded question, textbook/table book, refiling; unmetered | 14.390 s, five sources | 42.023 s | No lost writing; real grade consumed 26.846 s. |
| 3, Dec 5 | 0:06.446 / 1 | Paired rubric, code PDF/EPUB; unmetered | 12.624 s, five sources | 14.165 s | Second-table exercise blocked; 458 ms refusal plus unmetered investigation. |
| 4, Dec 6 | 1:17.907 / 1 | Second paired rubric, symbols/math; unmetered | 10.629 s, five sources | 11.056 s | Same block on another source; 427 ms refusal. |
| 5, Dec 7 | 0:42.997 / 1 | Tables, figures, footnote, reopen checks; unmetered | 11.074 s, five sources | 15.611 s | Ambiguous question; handwritten route absent; two controlled silent saves, 4.016 s total including 3 s injected delay. |

Total saved review credit: **3:41.315**. No demonstrated data loss. Two intended second-table exercises remain unmade.

## Felt slow

[Every retained measurement, slowest first](felt-slow.md). Longest natural waits: real Explain checking **26.846 s**; YouTube imports **8.112, 6.346, 5.840, 5.835 s**, and **4.891 s bridge-only** on Day 1; textbook PDF **3.327 s**. Import/checking states were visible. The two controlled silent table saves are finding 2. First feedback at 100 ms was not comprehensively instrumented; action completion over 100 ms alone is not evidence of a missing acknowledgment.

## What passed

- Five dated Mac visits saved review records on the intended dates; all six FSRS transitions matched.
- Twenty-five imports survived reopening; 20 file/text originals matched their inputs.
- Five pre-classification table exercises received their source skills.
- Skill lists and skill review included inherited exercises; refiling also propagated to the edited exercise.
- All pasted bodies and downloaded video caption cues were preserved by the checked comparisons.
- PDF tables, code, symbol bullets and figures; EPUB code, math, verse and footnotes survived in the tested fixtures.
- A failed table-exercise write displayed the reason; retry after recovery saved exactly one exercise. [Failure](d5-cell-write-failure.png).
- Review/checking and ordinary import waits showed visible feedback; real grading left the recorded rating to the learner.

## Boundaries and cleanup

All direct writes are under `codex-out/importer`; library writes went through the UI. No repo/product edits, commits, pushes, personal-library/installed-app access, server changes or extra browser launches. One active owned context/page was used for the retained journey. Two preliminary driver attempts ended before the first rating (closed stdin and a wrong selector); automation timeouts/terminal input recovery are excluded from findings and app latency. The main driver and its owned context/page were closed after evidence collection. Non-image artifacts remain below 200 KB. The small helper `.cjs` files are command fragments evaluated by `driver.cjs`, not standalone product tests.
