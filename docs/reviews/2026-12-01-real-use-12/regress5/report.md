# regress5 — Round 12

Used the supplied Mac release build and the separate 390 × 844 touch-enabled iPhone build in connected WebKit, over December 1–3, 2026. Replayed Round 11's fixes and nearby actions: typed Fact notation, delayed chat-delete Undo, Find/reload, concurrent diagram changes, rich table paste, copying notes with pictures/drawings, and Settings loading/retry. Three confirmed failure groups below come from [the friction log](log.md). These were compressed regression visits with short recorded reviews, not full ten-minute learning sessions. All writes outside the app are in this folder; the library was inspected read-only. Native Quit, OS clipboard integration, native phone selection handles, sync, goal/bonus laps, missed days and exhaustion of the new-exercise limit were not certified. Clipboard checks used browser copy/paste events; text selections used DOM ranges, with actual app handlers processing the paste. Prior findings and reports were checked for duplicate families.

## Findings

### 1. F1119 remains when a word inside the table cell is selected

**S1 — Mac and iPhone. Mac 2/2 and iPhone 2/2, with reload between trials on each device.** Unselected learning material is overwritten and saved. Undo may recover the transaction while its history is available; this is not a claim that every recovery path is impossible.

1. From a fresh page, open a source's **Source note**. Paste or create a two-column table with `Recall first | Tuesday` and `Recall again | Wednesday` in two body rows. Let it save.
2. Select only `first` inside the first cell. Do not select the whole cell or its neighbor.
3. Paste HTML `<p><b>Check gaps</b></p><p><i>Explain again</i></p>` with corresponding plain text.
4. Leave/reload and reopen the note. Repeat on `again` in the next row.

**Actual:** `Recall first | Tuesday` becomes `Check gaps | Explain again`; the second run changes `Recall again | Wednesday` the same way. Both the unselected `Recall ` prefix and the untouched neighboring day disappear. No warning appears. The exact selected strings were recorded as `first` and `again`.

**Expected:** Replace only the selected word inside that cell, retaining its prefix and every unselected cell. Flatten paragraph breaks within the cell while retaining inline formatting, as the fixed caret case does.

**Evidence:** [first selection](d3-table-selection-before-0.png), [first overwrite](d3-table-selection-after-0.png), [repeat selection](d3-table-selection-before-1.png), [repeat overwrite](d3-table-selection-after-1.png), [row results](table-results.jsonl). Phone evidence: [first selection](phone-d2-table-before-0.png), [first overwrite](phone-d2-table-after-0.png), [repeat selection](phone-d2-table-before-1.png), [repeat overwrite](phone-d2-table-after-1.png), [saved phone note](phone-d2-audit.json). Mac paste dispatch measured **9 / 7 ms**, phone **13 / 7 ms**; the defect is destructive replacement, not latency.

**Suspected code:** `apps/desktop/src/editor/notion.ts:435–436` returns without the flattening guard whenever `selection.empty` is false. The underlying table paste then spreads the incoming paragraphs into adjacent cells. F1119's empty-caret case passed in this run.

**Suggested fix:** Apply the rich-content flattening to a text selection whose ends are within the same table cell, then replace that selection only. Preserve deliberate rectangular/cross-cell paste separately and guard selection → save → reload.

**Neighbor, iPhone 2/2 (S2): cross-cell text selection + list splits the table.** From the same saved table, select ordinary text from the start of the first body cell through the end of the next cell, then paste `<ul><li>Retrieve</li><li><a href="https://example.com">Compare</a></li></ul>`. This is a text range spanning cells, not a rectangular cell selection. The table splits: Retrieve remains in the first table, Compare becomes a bullet outside it, and remaining rows become a second table with blank leading cells. Undo, save/reload and repeat produced the same result. No additional unselected words disappeared, but the table structure broke. Expected: a deliberate replacement within the existing table. The same selection guard is a candidate, though the exact table-paste handler needs tracing. Preserve the table when resolving cross-cell text selections. Evidence: [first](phone-d3-cross-cell-list.png), [repeat](phone-d3-cross-cell-list-repeat.png), [saved note](phone-final-audit.json). A single formatted link replacing text inside one cell passed: [link control](phone-d3-link-selection.png).

### 2. F1120 neighbor: a pasted picture replaces an existing picture elsewhere in the destination note

**S1 — Mac, 2/2 independent destinations: Learning and Teaching.** The original PNG remains on disk, but its note link is silently replaced. Existing learning content therefore changes to the wrong picture.

1. From a fresh page, open a source note and paste a red PNG labeled `Recall first`; it saves as `images/pasted.png`. Include a drawing and copy the note through its editor.
2. Open **Learning → Your note**. Paste a different blue PNG labeled `Keep this BLUE picture`; let it save as that note's own `images/pasted.png`.
3. Place the cursor after the blue picture and paste the copied source note.
4. Reopen the destination and inspect its first picture. Repeat with Teaching and another blue picture.

**Actual:** Both the preexisting picture and the newly pasted picture show the red source image. Both Markdown links now name `images/pasted-2.png`. The original blue `images/pasted.png` still exists, but nothing in the note links to it. This reproduced in both skill notes and survived reopening.

**Expected:** The blue destination picture remains intact; only the incoming red picture's link should follow its newly allocated filename.

**Evidence:** [Learning](d1-existing-image-replaced.png), [Teaching](d1-existing-image-replaced-2.png), [saved links and PNG hashes](image-link-audit.json). The copied-file hashes match the source red PNG, while each original destination PNG has a different hash. Copying the same note twice into an initially empty source note also rewrote both existing and incoming links to the second filename, though identical image contents hid the error there.

**Suspected code:** `apps/desktop/src/editor/NoteEditor.tsx:900–905` finds **every** image node in the document with the original relative path and rewrites all of them. It does not restrict the rewrite to the pasted range.

**Suggested fix:** Track the incoming image nodes through the paste transaction and asynchronous attachment copy. Rewrite only those nodes, preserving existing references even when both notes use the same basename.

### 3. F1115 remains for negative chemical charges

**S2 — Mac and iPhone. Mac 2/2; phone 2/2 for `Cl−`, plus the ASCII `Cl-` neighbor.** Ore positively endorses the neutral atom when the answer requires an ion.

1. From a fresh page, start a Fact review, reveal the answer, and use **Edit exercise**. Set the question to `What is the exact symbol for chloride, including its charge?` and answer to `Cl−`.
2. Save, leave review, and start again. Type `Cl`, choose Sure when offered, and Check.
3. Compare the highlighted rating with the displayed answer. Repeat without accepting the suggestion. Restore the original exercise afterward.

**Actual:** The local check accepts `Cl` for `Cl−`. The Mac highlighted Hard on the first trial and Good on the fresh-question repeat. The phone highlighted Hard on both trials because that exercise retained its second-try state from the notation matrix. `Cl` for ASCII `Cl-` also matched. These are positive matches, not a neutral manual-rating fallback. No incorrect suggested rating was committed. After one real Mac check timed out with a manual fallback, the remaining Mac notation matrix used the documented `grade` failure hook to isolate the local matcher. The phone has no AI by design.

**Expected:** A missing negative ionic charge is not a correct exact symbol. Handle the learner's answer conservatively without a positive suggestion.

**Evidence:** [Mac first](d1-chloride-charge.png), [Mac repeat](d1-chloride-repeat.png), [phone first](phone-d1-chloride.png), [phone repeat](phone-d1-chloride-repeat.png), [ASCII minus](phone-d1-chloride-ascii.png), [Mac results](answers.jsonl), [phone results including suggested classes](phone-answers.jsonl).

**Suspected code:** `apps/desktop/src/fact-check.ts:30–31` extracts only positive charges; `minuses` above it protects minus signs before numbers, not after element symbols. Normalization then removes the trailing minus. This is the negative-charge branch of F1115, not recurrence of its now-working positive-charge example.

**Suggested fix:** Compare both positive and negative ionic charges, including Unicode superscript/minus forms, without confusing prose hyphens with charge notation. Add missing-charge and changed-charge examples to the existing Fact guard on both builds.

## UX misses

- **Numeric equivalents:** `1 000` matches `1,000` but does not match `1000` locally, on both builds. The phone requires manual resolution; the Mac may call AI for the latter. Recognize unambiguous thousands-grouping equivalence when the exercise tests a value. No wrong rating was forced, so this is a consistency miss rather than a correctness finding.
- **Tutor wait:** A one-sentence question remained at “Reading your sources…” until I stopped it after **62,835 ms**. The UI did show a wait state and Stop. Its “about 10 seconds” hint became unhelpful. This was one live attempt, not a twice-confirmed product defect; no model-quality claim is made.

## Known rows and regression verdicts

| Row | Result in this run |
| --- | --- |
| F1113 | Delayed chat delete followed immediately by Escape and ⌘Z restored the chat twice. Its saved chat file remained present. |
| F1114 | Mac Find jumps to stations 36 and 37, then immediate reload, restored the visible passage within 1 px, 2/2. The same two phone jumps held within 1 px, 2/2: [phone position audit](phone-find.jsonl). |
| F1115 | Positive sodium charges, Co/CO, kW/KW and s/S no longer received positive local matches. Title Case prose was accepted. Negative-charge gap is finding 3. |
| F1116 | Red then blue on Recall in A, resizing that same shape in B: both properties survived, 2/2. |
| F1117 | Final corrected-coordinate repeats: rename in A, move Recall in B saved under the new name, updated B's title and note link, and left no old-name file, 2/2. See [final rename audit](rename-final.json). |
| F1118 | Undo after merging worked in both windows. Removing Memory in A and moving Recall in B preserved the deletion; Undo in A restored Memory while retaining B's move, then Undo in B removed that move, 2/2. See [property audit](diagram-properties.json) and [deletion audit](diagram-removes.json). |
| F1119 | Rich paragraphs at an empty caret preserved neighboring cells. Nonempty same-cell text selection fails; cross-cell text selection plus a list splits the table: finding 1. |
| F1120 | Image files now copy beside the destination. Basename collision rewrites an existing image too: finding 2. |
| F1121 | Copied source note retained its drawing after reload and in skill-note destinations. Same-session and repeated pastes also retained diagrams. |
| F1122 | Slow settings reads said Loading; failed reads offered Try again; clearing failure and retrying recovered in place, 2/2. |

The drawing-removal check removed a **shape** through the drawing UI. Removing the underlying diagram file is not exposed by that UI; no filesystem deletion was performed. An early rename/reopen attempt closed the other sheet and showed an old empty link, but it was not reproduced reliably and is not a finding. The final verified repeats passed. WebKit's Playwright `boundingBox()` returned incorrect positions for some SVG text; corrected repeats use DOM `getBoundingClientRect()`. Failed locator attempts and their timeouts are tester overhead, not learner latency.

## What passed

- One intended Good rating per day on each device persisted; no wrong notation suggestion was committed.
- Review dates moved with the page clock and the tested due dates advanced from those days.
- Interrupted Find navigation retained the last passage on both builds.
- Rich caret paste kept the neighbor and retained bold, italic and link formatting.
- Picture files and drawings copied into an empty source note after reload; repeated paste retained two diagram blocks. The first picture was initially blank while its copy landed; no separately reproduced rendering failure is claimed.
- Existing-picture collision aside, source → skill note copy brought the drawing and incoming image.
- Concurrent same-shape styling/resize, separate shape deletion/move, and their Undo operations preserved independent edits.
- Final two-window renames followed the new filename and updated the note link.
- Settings loading, read failure and in-place retry worked.
- Chat deletion could be undone before the delayed write finished.

## Saved-state checks

[Mac audit](audit.json) reads the canonical review/session journals. The seeded December 1 historical review is excluded. The run added exactly these reviews, with restored original wording:

| Day | Recorded review time | Rating | Next due | Receipt |
| --- | ---: | --- | --- | --- |
| Dec 1 | 259 ms | Good, hypercorrection | Dec 7 | 1 reviewed, 1 kept, 1 rescued, +5 days |
| Dec 2 | 383 ms | Good, retrieval advantage | Dec 18 | 1 reviewed, 1 kept, 1 rescued, +19 days |
| Dec 3 | 373 ms | Good, agent workflows | Dec 11 | 1 reviewed, 1 kept, 0 rescued, +9 days |

[Phone accounting](phone-accounting.json), read from IndexedDB, confirms the same three exercises rated Good with the same December 7 / 18 / 11 due dates and the same one-review receipts. Recorded times were **435 / 309 / 279 ms**. The on-disk phone seed was not treated as evidence of browser writes.

These tiny committed-review times exclude the many edit/restart checks and are not the duration of the simulated visit. `review-session.ts:426–453` measures active exercise time; `:667–668` adds rated time with the per-exercise cap. No full-goal or bonus-lap claim is made. The generated notebook remains Reading; no new-exercise drafting/limit claim is made. Phone changes are checked in IndexedDB rather than inferred from its untouched on-disk seed.

## Where the minutes went

Recorded review time is exact. Reading, writing and investigation were interleaved and not separately timed; inventing human study minutes would be misleading. Sampled waits overlap the activity and are not additive totals. Wrong-locator timeouts and scripted settling delays are excluded from learner costs.

| Day | Review, Mac / phone | Reading/writing | Adding | Waiting | Lost work / detours |
| --- | ---: | --- | --- | --- | --- |
| 1 | 0.0043 / 0.0073 min | Notes, table, copied pictures/drawing; unmeasured | Note attachments unmeasured; phone notebook 205 ms | Settings controlled waits; tutor stopped at 62.835 s | 2 existing picture links replaced; wrong chloride match twice |
| 2 | 0.0064 / 0.0052 min | Two-window diagrams and long-note navigation; unmeasured | Notebook ready in 816 ms | Find 52 / 39 ms | Phone: 2 rows overwritten outside selection; corrected SVG automation overhead excluded |
| 3 | 0.0062 / 0.0047 min | Selected-text table paste, final rename checks; unmeasured | None | Paste dispatch 9 / 7 ms | Mac: 2 table rows overwritten outside selection; phone: table split twice |

## Felt slow

Every valid captured action interval is listed, slowest first, in [waits.md](waits.md). The tutor's 62.835 s was stopped rather than completed. Settings intervals include injected 2.2 s reads or 1.8 s retries. The first real Fact check's logged 36 ms ended when checking **started**, so it is excluded as a completion measurement; it later showed a timeout/manual-check state. Likewise the second chat-Undo measurement matched an older toast and is excluded as a latency measurement, though the restoration itself was verified. Browser touch-dispatch overhead is included in phone action intervals. First-frame acknowledgement was not separately instrumented for every press, so these measurements cannot certify the 100 ms rule globally.
