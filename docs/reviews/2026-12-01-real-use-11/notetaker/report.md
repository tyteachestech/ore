# Notetaker — three days of mixed notes

Used the supplied Mac release page and separate iPhone page on December 1–3, 2026, in connected WebKit, at 1280×800 and 390×844 with 2× screenshots. Wrote source and skill notes containing tables, callouts, toggles, inline/display equations, code, bullet/numbered/to-do lists, links, pictures and a Mac diagram; edited, undid/redid, left, reloaded and reopened them. **Three confirmed findings: one destructive table-paste issue and two attachment-copy issues.** Mac files and phone IndexedDB were checked. These were compressed note-focused visits with one short controlled Mac review per day, not full ten-minute study sessions. The independent phone seed cannot receive the Mac edits: equivalent blocks were entered through its editor, without claiming sync. Read the agreements, daily-session design, previous rounds' findings/coverage and relevant registry rows through F1111. Skipped AI-quality testing, full goals/bonus laps, missed days, quota exhaustion, native iOS keyboard/selection, OS clipboard integration and native app quitting. Rich web-style paste used authored HTML clipboard fixtures, not a live third-party website. The native image-drop handler was exercised with a file path; an ordinary DOM file drop was not a valid stand-in. Phone diagram creation and newly pasted image rendering could not be validated in this setup. No product files or shared services were changed. [Friction log](log.md).

## Findings

### 1. Pasting formatted paragraphs into a table overwrites two cells

**S1 · Mac and iPhone · Mac 3/3, iPhone 2/2. Related F688/F691, with an uncovered rich-text-at-caret path.** This cost the most: ordinary writing replaced existing learning material, including a neighboring cell that was never selected. The overwrite saved and survived reopening. Undo recovered it while the editing session remained open; this is destructive replacement, not a claim that every recovery path is impossible.

1. From a fresh Mac page, open **The Testing Effect → Source note**. On iPhone, open **Learning → Your note**.
2. Insert a two-column table. Put `Reread` / `Today` in a body row (phone case: `Tuesday` / `Explain retrieval`). Let it save.
3. Put a collapsed text cursor at the end of the first cell. Do not select either cell. The recorded Mac cursor was in `Reread`, offset 6; phone was `Tuesday`, offset 7; selected text was empty.
4. Paste two formatted paragraphs, e.g. clipboard HTML `<p><b>Check errors</b></p><p><i>Explain again</i></p>`, with the corresponding two-line plain text.
5. Let autosave finish, then reopen the note. Repeat on another row or after reload.

**Actual:** the first cell becomes `Check errors` and its neighbor becomes `Explain again`. `Reread` and `Today` disappear. The same happens with unstyled `<p>` elements. The app gives no warning. Day 3 Mac paste dispatch took 22 ms; this is a correctness failure, not a long wait.

**Expected:** insert the paragraphs at the cursor in the current cell, preserving its existing text and every unselected neighbor. Flattening their paragraph break to a space is consistent with the existing plain-text behavior.

**Evidence:** [Mac before](d3-cell-before.png), [Mac after](d3-cell-after.png), [Mac after reload](d3-cell-saved.png), [earlier Mac repetition](d2-cell-rich-paste-repeat.png), [phone first](phone-d2-rich-cell.png), [phone repeat](phone-d3-rich-cell-repeat.png), [saved phone overwrite](phone-d3-overwrite-notes.json). The Mac Day 2 saved note is in [d2-the-testing-effect-why-re.md](d2-the-testing-effect-why-re.md). The affected rows were restored through the editor/Undo afterward.

**Suspected code:** `apps/desktop/src/editor/notion.ts:400` explicitly skips `pastePlain` whenever the clipboard has HTML; `:402–404` protects only the plain-text table path. `apps/desktop/src/editor/editor.ts:51–52` describes the table plugin spreading pasted lines into later cells. The test at `apps/desktop/test/editor-paste.test.ts:97` checks paragraphs *inside an incoming HTML table*, not standalone rich paragraphs pasted at an existing cell cursor.

**Known-row distinction:** F688's plain multiline paste control passed: `RereadPlain one Plain two` stayed in the first cell and `Today` stayed beside it. F691 describes paragraphs becoming columns, but its guard covers the incoming-table case. Treat this as the remaining rich-paste branch of that family, not proof that either exact guarded case regressed.

**Suggested fix:** intercept non-table rich content at a text cursor inside a cell, flatten its block boundaries into that cell while retaining inline formatting, and preserve neighboring cells. Keep rectangular table/cell-selection paste behavior separate, and add the browser journey with autosave/reopen.

### 2. Copying a note leaves its images behind

**S2 · Mac · 2/2 checked destinations: Learning → Teaching and Learning → source note.** Text, formatting and tables arrive, but the copied picture is broken. The original picture remains intact in Learning; this is incomplete copying, not deletion of the original.

1. From a fresh page, open **Learning → Your note** and paste a PNG screenshot with accompanying text. Wait for it to display and save.
2. Select the whole note: this editor takes two presses of ⌘A to expand from a block to the note. Copy it.
3. Open **Teaching → Your note** and paste the rich content. Alternatively paste it at the end of a source note.
4. Scroll to the image and reopen the destination.

**Actual:** the destination saves `![](images/pasted.png)` but has no corresponding image file. The browser image has `naturalWidth: 0`; no copy failure is explained. Learning's image has width 480 and its file exists. The same-session diagram copied successfully beside it, making the incomplete image copy particularly easy to overlook.

**Expected:** copy the referenced picture into the destination note's assets and update the link, including collision handling.

**Evidence:** [Teaching broken image](final-teaching-broken-image.png), [source broken image](final-source-empty-diagram-image.png), [working original picture](d1-skill-image.png), [asset existence checks](d3-audit.json). Both missing references survive reopen. The repeated source paste happened after a reload; that also exposed the separate diagram issue below.

**Suspected code:** `apps/desktop/src/editor/NoteEditor.tsx:871–920` tracks and brings diagrams only. `:1215` resolves every ordinary relative image against the destination note's folder. The copied HTML contained `<img src="images/pasted.png">` with no durable source-folder information.

**Suggested fix:** copy all note-owned image attachments through core when pasting between notes, and rewrite their destinations to the new files. Carry enough origin information in the clipboard to do this after reopening as well; explain any failed attachment copy instead of silently saving a broken link.

### 3. F991 returns when the copied diagram outlives a reload

**S2 · Mac · 2/2 after-reload destinations: source note and Habits. Same-session control passed.** A diagram copied yesterday cannot be reused after reopening Ore even though the clipboard still contains its block.

1. From a fresh page, open **Learning → Your note**. Use `/diagram`, **Type a map**, and add a small drawing such as `Recall -reveals-> Gaps`; close with Done and wait for its preview.
2. Copy the note containing that diagram. Keep the clipboard contents unchanged.
3. Reload/reopen Ore, then open a different source or skill note that does not already have that diagram filename.
4. Paste the copied rich note and inspect the diagram. Repeat with a fresh copy, reload and another destination.

**Actual:** the note says **Empty diagram: click to draw**. Its Markdown references `diagrams/diagram-1.excalidraw`, but the destination has no file. The original Learning drawing still opens with Recall, Gaps and Feedback. Copying Learning → Teaching without the intervening reload copied the scene correctly.

**Expected:** the paste carries the drawing even if the app was reopened between copy and paste.

**Evidence:** [source empty diagram](final-source-empty-diagram-image.png), [Habits repeat](final-habits-empty-diagram.png), [original reopened on Day 3](d3-diagram-reopened.png), [source missing-file check](d3-audit.json), [additional attachment checks](attachments.json).

**Suspected code:** `apps/desktop/src/editor/NoteEditor.tsx:872` stores the clipboard's origin in module-only `copiedDiagrams`; `:917–919` requires that memory before calling `bringDiagrams`. Reload clears it. The HTML/plain clipboard values survive in the test's clipboard stand-in, as an OS clipboard would, but carry no replacement origin information.

**Suggested fix:** put persistent origin information or self-contained diagram data in the clipboard payload, then copy through core on paste. Extend F991's journey with copy → reload → paste; do not depend solely on a module variable.

## UX misses

- **Mac table actions required hunting.** Right-clicking a cell offered no table menu; the needed row/column actions appeared on separate hover handles. I expected the cell's context menu to offer the same operations. Expose those existing actions there; no standing explanation is needed. This was one exploratory observation, not a separately confirmed defect. The phone's **Table actions** menu was findable and worked.
- No additional new validated UX miss. Previously reported collapsed-toggle view state and bracket-link behavior were not counted again.

## Known rows seen again

- **F991:** confirmed in the reload-between-copy-and-paste path, 2/2; same-session copying passed.
- **F688/F691 family:** rich paragraphs at an existing cell cursor still overwrite neighbors. F688's plain-text control passed; F691's whole-table-input guard is a different case. Preserve these identifiers when triaging the uncovered branch.
- **F999/F1013:** failed mixed-note save showed **Try again**, retained the draft across reload, and saved when the failure hook was gone. No recurrence observed.
- **F1001:** following the phone skill note's source link and returning restored the skill note. An immediate DOM read during the slide saw the leaving editor; after settling it was correct, so that observation is excluded.
- Excluded open rows were not promoted to findings.

## What passed

- Source-note headings, lists, callout, toggle, inline/display math and code survived Mac navigation, reload and three days of further edits.
- A rich HTML table, bold/italic text, quote, ordered list and external link pasted into a note outside a table and saved as readable Markdown.
- Row/column insertion and deletion, and their undo/redo, worked through Mac controls and the phone Table actions menu.
- Whole rich-note paste could be undone and redone; runs of text/code edits could be undone/redone.
- A PNG pasted into a Mac skill note saved and rendered after reload; image insertion undo/redo worked.
- A PNG delivered through the app's native-path drop handler saved in the source note; undo removed it and redo restored it.
- A three-node diagram could be made, undone/redone, closed and reopened on Day 3.
- Same-session diagram copy between Mac notes brought its scene; note links kept their `ore:item/…` destination.
- A failed source-note save kept all mixed blocks and its new sentence across reload, then recovered.
- Phone mixed-note paste undo/redo, later formula editing, toggle taps and final writing survived reload in the same page's IndexedDB.
- No accidental duplicate prose was found beyond deliberately pasted text: the second Teaching heading and repeated bullet pair on phone came from explicit test input, not an autosave duplicate.
- Three Mac review writes have the intended dates, recorded ratings and subsequent due dates; no phone review writes were made.

## Saved files and daily accounting

Canonical Mac notes are under `codex-out/libs/notetaker/items/2026/the-testing-effect-why-retrieval-beats-rereading-01M8RQNV4W7652SHFB12W7KX28/notes.md` and `skills/{learning,teaching,habits}/notes.md`. [Day 1](d1-audit.json), [Day 2](d2-audit.json), and [Day 3](d3-audit.json) record hashes and attachment existence; only the small notes touched here were copied as evidence. Phone changes were inspected in IndexedDB, **not** inferred from its unchanged seed folder: [Day 1](phone-d1-notes.json), [Day 2](phone-d2-notes.json), [Day 3 final](phone-d3-notes.json). The phone's overwritten table was separately captured before Undo.

| Day | Recorded rating | Credited review | Next due (PST) | Receipt |
| --- | --- | ---: | --- | --- |
| Dec 1 | Again, hypercorrection, `…V2EA` | 23,192 ms | Dec 2 08:00:35 | 1 review, 0 kept, 0 rescued, no cut gems |
| Dec 2 | Good, hypercorrection, `…V2EA` | 13,286 ms | Dec 4 08:00:51 | 1 review, 1 kept, +1 day, 0 rescued |
| Dec 3 | Again, `…D477` | 310 ms | Dec 4 08:00:27 | 1 review, 0 kept, 0 rescued, no cut gems |

The Day 1 end screen showed **<1 min** and **1 missed**, consistent with 23.192 seconds. The [receipt counts](sessions.json) for all three visits match the new review rows. The seed has an earlier Dec 1 review; it is not counted as this run's work. Day 2/3 Home reset the day's minutes. Notes written on later days did not change the earlier review times. Review timing is measured per exercise (`review-session.ts:425–453`), pausing while hidden or reading; these brief visits did not exercise the cap or bonus lap. No source was newly imported or finished, so new-exercise-limit behavior was not tested.

## Where the minutes went

The review figures are exact saved values. Reading/writing and investigation were interleaved with automation and were **not separately timed**; assigning them human study minutes would be misleading. This is a coverage limitation of this run.

| Day | Review | Reading / writing | Adding | Waiting: recorded action intervals | Lost work / detours |
| --- | ---: | --- | --- | ---: | --- |
| 1 | 0.3865 min Mac; 0 phone | Source mixed blocks; Learning plan and diagram; phone equivalents. Not timed. | No new sources; note blocks and one PNG | 2.544 s, plus 0.937 s of setup-only reopen measurements | Table-action hunt; first broken image copy. Recovery time unmeasured. |
| 2 | 0.2214 min Mac; 0 phone | Reuse plans, table edits, failed-save recovery, phone link return. Not timed. | One native-path PNG drop | 1.468 s; excludes the 5 ms invalid DOM-drop probe | Two Mac table overwrites, first phone overwrite; two empty-diagram pastes. Undo/manual checking cost unmeasured. |
| 3 | 0.0052 min Mac; 0 phone | Reopen, repeat paste, repair table, phone formula and reflection. Not timed. | No new sources | 0.556 s | One Mac and one phone table overwrite; confirmed saved overwrite before recovery. |

These interval sums are **not total waiting time**: some end at click/paste dispatch, others at a usable screen. Fixed test settling pauses and locator mistakes are excluded from learner costs. No repeatable silent >1 s wait was established. The largest measured screen-opening interval was the phone's initial 1.194 s; first visible feedback was not separately measured.

## Felt slow

All completed performance measurements appear below, slowest first. `timings.jsonl` is the raw record. “Dispatch” does not mean the background save/copy finished. The script did not consistently instrument the first visual acknowledgement at 100 ms, so these figures cannot establish that every press met that threshold.

| Day | Action | ms | Endpoint / limit |
| --- | --- | ---: | --- |
| 1 | Phone Day1 open | 1194 | screen/control ready |
| 2 | Phone Day2 reload | 578 | screen/control ready |
| 3 | Phone Day3 reload | 534 | screen/control ready |
| 1 | Open Mac | 477 | setup-only launch |
| 2 | Day2 reopen notes | 475 | screen/control ready |
| 1 | Open Mac | 460 | setup-only launch |
| 1 | Open Mac | 444 | Home ready |
| 1 | Save diagram and close | 325 | screen/control ready |
| 1 | Open Testing Effect | 259 | screen/control ready |
| 2 | Phone follow note link | 197 | screen/control ready |
| 2 | Native-path image drop | 195 | screen/control ready |
| 1 | Phone open Testing Effect | 150 | screen/control ready |
| 1 | Phone paste mixed note blocks | 48 | dispatch complete; background work may continue |
| 1 | Day1 review open | 47 | dispatch complete; background work may continue |
| 2 | Day2 paste copied plan into source note | 23 | dispatch complete; background work may continue |
| 1 | Add table column | 22 | dispatch complete; background work may continue |
| 3 | Paste formatted paragraphs into a cell | 22 | dispatch complete; background work may continue |
| 1 | Paste rich study plan | 20 | dispatch complete; background work may continue |
| 1 | Day1 rating Again | 15 | dispatch complete; background work may continue |
| 1 | Copy mixed note to Teaching | 12 | dispatch complete; background work may continue |
| 1 | Paste another note into Teaching | 8 | dispatch complete; background work may continue |
| 2 | Drop PNG into source note | 5 | invalid DOM-drop probe; no image inserted; excluded |

## Setup limits and cleanup

Active journeys used one context and one page; the Mac journey context was closed before the phone context opened. Startup driver attempts were interrupted, including an idle connection discovered during cleanup. Each phone journey stayed on the same page across its three dates. A final read-only Mac visit at Dec 3 noon captured the off-screen broken attachments. The supplied WebKit connection, app servers and bridge were not launched or stopped. All test pages/contexts were closed. `git status --short` was clean; only ignored files under this tester folder were written. The inspected checkout was `b27c47e4ad9351207a73a3819022524d3c381442`; this is not an independent attestation of the served bundle.

The supplied phone converter points new pictures at `/library-file`, while its writes live in IndexedDB. The PNG was saved there but could not be served through that URL; this is excluded from product findings. The phone slash menu did not offer diagram creation, so this run makes no phone diagram-editing claim. No native iCloud sync, OS pasteboard persistence, hardware keyboard, touch selection handles or native Quit was validated. Clipboard tests dispatched normal copy/paste events with plain/HTML/file payloads; they did not call editor transactions or modify library files directly.
