# Drawer — four days thinking in diagrams

Used the supplied release Mac page in connected WebKit over **November 30–December 3, 2026**, with one short review before drawing each day. Built a ten-box retrieval map and a skill practice map; edited labels and connections, moved/resized/deleted/restored boxes, grouped/aligned, exercised twenty Undo/Redo steps, copied boxes within and between drawings, pasted text and a screenshot, nested diagrams in a toggle and callout, typed between diagrams, reread the open note, and tested slow/failed saves. Checked search, Collected and saved Markdown/JSON. **Six repeatable findings below, including one F990-related recurrence.** These were compressed visits, not four full human study sessions. The separate iPhone seed has no drawings or Mac edits; its original source note opened, but same-diagram viewing/panning/clipping could not be tested. Skipped native app quit, physical trackpad/iOS gestures, sync, full-goal/bonus-lap endings, missed days, new-exercise-limit saturation, imports, and the previous 728-element paste test. No product files changed. All owned pages/contexts closed; shared services left running. Checkout observed: `a5719e03fe819cadbfb4074454b0d32616c88285` (not an attestation of the separately served build).

[Chronological friction log](log.md) · [file and review audit](audit.json) · [read-only audit script](audit.py) · [raw timings](timings.jsonl) · [app/CLI responses](bridge.jsonl).

## Findings, most severe first

### 1. A drawing whose save failed is lost when the app reloads

**S1 · Mac · 2/2 attempts.** Only the unsaved additions disappeared; previously saved drawing content survived.

1. From a fresh page, open the Testing Effect source, Source note, and a saved diagram. To construct the case, use `/diagram`, make a small map, Done, then reopen it.
2. Set `window.__ORE_FAIL = { diagram: "Drawer disk temporarily unavailable" }`.
3. Draw and label another box. Wait for **Not saved** and its Retry button.
4. Reload the page before Retry. The reload clears the injected fault.
5. Open the same source note and diagram again.

**Expected:** retain a recoverable local drawing draft through interruption, as text-note drafts now do, or otherwise provide recovery for the unsaved work. **Actual:** the drawing reopens at its last successful save; the new box is gone and no draft/recovery action appears. `Unsent drawing A` and `Unsent drawing B` both disappeared. A control that cleared the fault and pressed Retry without reloading saved `Retry keeps this thought` correctly.

**Evidence:** [A before](d3-unsaved-before-reload-a.png), [A after](d3-unsaved-after-reload-a.png), [B before](d3-unsaved-before-reload-b.png), [B after](d3-unsaved-after-reload-b.png); [saved control](day3-save-recovered.json), [later file audit](day3-final-source.json). Scripted actions are in the driver session and [save control](day3-save.cjs).

**Suspected location:** `apps/desktop/src/Diagram.tsx:49` holds the latest drawing only in a ref; `:151–158` retains a failed unmount save only in an in-memory retry closure. There is no counterpart to the persistent note draft at `apps/desktop/src/Notes.tsx:53`. This is the diagram equivalent of F1013, **not a claim that its text-note fix regressed**.

### 2. Pasting boxes into a skill drawing also writes raw scene data into its note

**S2 · Mac · 2/2 skill-note pastes, on separate drawings/days.** The drawing file remains, but its note link is replaced by unreadable text. A source-note control did not reproduce it.

1. From a fresh page, open **Learning → Your note**. Create a diagram containing a labelled box, save it and reopen it.
2. Click the box and press ⌘C.
3. Press Done, then click the diagram preview to reopen it.
4. With the opened drawing holding keyboard focus, press ⌘V **before clicking its canvas**.
5. Press Done. Read the skill note, wait for its save, then reopen the page.

**Expected:** paste the box only into the drawing. **Actual:** the copied box appears in the drawing, but serialized `{"type":"excalidraw/clipboard",...}` also replaces the diagram link in the underlying skill note. The first cross-note paste left **17,904 characters** in the skill note; the second single-box repeat grew it from **17,965 to 18,881 characters** and removed the newly created diagram link. The on-screen preview can remain cached briefly even though its saved link is gone.

The second reproduction used ordinary clicks and ⌘C/⌘V, **no programmatic focus or synthetic paste event**. At paste, `document.activeElement` was `.draw`, while the browser selection still belonged to the underlying ProseMirror note. Synthetic clipboard events were used separately for the image/plain-text fixture and are not this reproduction.

**Evidence:** [note after first discovery](d3-skill-json.png), [second paste](d3-skill-paste-repeat.png); compare [before](day3-skill-control.json) and [after](day3-skill-paste-repeat.json), key `skills/learning/notes.md`. [Repeat script](day3-skill.cjs).

**Suspected location:** `apps/desktop/src/draw/Editor.tsx:829–851` handles paste on `document` during bubbling, gated by active focus. The underlying note can receive the clipboard event first through the retained selection. Its normal text-paste path is not excluded when the drawing is open (`editor/NoteEditor.tsx:921`). Event ordering is an inference, not an instrumented proof.

### 3. Rename, Done, and a panel switch can strand the saved drawing

**S2 · Mac · 2/2 fresh Day 4 reproductions, plus the original Day 1 source map. F990-related recurrence.** This has the inverse filename mismatch from F990’s original report.

1. From a fresh page, open the Testing Effect source and Source note.
2. Insert `/diagram`; use Map to enter `Return check -keeps-> Diagram whole`, then ⌘Enter.
3. Immediately rename it, press Enter, then Done.
4. Immediately switch to **Collected**, then back to **Source note**.
5. Wait for saves, reload and reopen the note.

**Expected:** renamed file and note link stay together. **Actual:** the files are saved under the new names, but the note keeps the old default links. It shows **Empty diagram: click to draw**, although the drawing bytes still exist.

| Attempt | Saved note target | Actual drawing file |
| --- | --- | --- |
| Day 1 source | `diagrams/diagram-1.excalidraw` | `retrieval-learning-map.excalidraw` |
| Day 4 repeat 1 | `diagrams/diagram-5.excalidraw` | `source-return-1.excalidraw` |
| Day 4 repeat 2 | `diagrams/diagram-6.excalidraw` | `source-return-2.excalidraw` |

All three broken source links remain in the final audit. **Passing controls:** two renames after a settled initial save, without immediately closing the note panel; another rename with a 600 ms pause before Done. The Day 1 skill snapshot also temporarily had an old link, but that later settled correctly, so it is **not** counted as a persistent reproduction. Recovering the original source map required reading the filesystem and pasting its correct Markdown image link through the note editor; the screen did not explain that recovery.

**Evidence:** [Day 2 return](d2-empty-on-return.png), [both fresh empty previews](d4-stranded-two-renames.png), [after reload](d4-rename-return-reload.png); [repeat script](day4-rename.cjs), [files after reload](day4-rename-verified.json).

**Suspected location:** `apps/desktop/src/Diagram.tsx:137–142` waits for save before queuing rename and finally calls the note’s rename callback; `:168–169` can close after its own queued save. `editor/NoteEditor.tsx:596–608` updates the link only through the mounted editor and returns when that view is gone. A panel switch can therefore leave the renamed file with its old link.

### 4. Closing a drawing clears the ability to undo its edits

**S2 · Mac · 2/2 close/reopen attempts.** Closing the sheet is a normal part of reading the source beside a diagram.

1. From a fresh page, open a saved drawing. Change a box label or paste a copied box.
2. While it stays open, verify ⌘Z and ⇧⌘Z undo/redo that change.
3. Press Done, then reopen the same drawing without reloading the app.
4. Press ⌘Z.

**Expected:** undo the drawing change during the same app session, or expose an equivalent undo at the note level. **Actual:** no change; the drawing’s Undo button is disabled. Twenty successive label edits all undid and redid correctly inside the open sheet, then history disappeared on close. The second attempt used copied boxes, with the same result. This costs reconstruction when a learner leaves the drawing to check the source and then changes their mind.

**Evidence:** [first reopen](d2-undo-after-close.png), [second reopen](d2-undo-after-close-repeat.png); [twenty-step script](day2-undo.cjs), [editing repeat](day2-edit.cjs).

**Suspected location:** `apps/desktop/src/draw/Editor.tsx:182` initializes history in a component-local ref. Closing unmounts it; no drawing-edit undo is handed to the surrounding note/window history. D82 says changes remain undoable until relaunch; ordinary notes explicitly hand their closed editing session to the app (`Notes.tsx:42`).

### 5. Search cannot find words inside saved diagrams

**S2 · Mac · `Correct with evidence` failed twice; a second distinct label failed too.** Searching the drawing’s filename worked.

1. From a fresh page, create a diagram in a source note with a unique label, such as `Correct with evidence` or `Refresh keeps me`.
2. Save it, close it and reload to confirm it is persistent.
3. Open ⌘K, type the label and wait for search to finish.
4. Compare with searching the drawing’s filename.

**Expected:** find the note containing the learner’s written concept, as for prose notes. **Actual:** only **Ask your library** is offered for either label. `retrieval-learning-map` finds the source-note passage containing the Markdown link, so search itself is working. The saved JSON contains the missing labels. I did not send these searches to the tutor, whose separate notes-retrieval gap is already F1009.

**Evidence:** [first label](d4-search-correct-with-evidence.png), [second label](d4-search-refresh-keeps-me.png), [filename control](d4-search-retrieval-learning-map.png); [search script](day4-search.cjs), [final files](final-mac.json).

**Suspected location:** `packages/core/src/db.ts:30,74–78,391–397` collects and indexes note Markdown but not the linked diagram labels. This is a discovery gap, not a broken file.

### 6. Done gives no saving feedback during a slow drawing write

**S3 · Mac · 2/2 injected delays.** The drawing eventually saves correctly.

1. From a fresh page, open a saved drawing.
2. Set `window.__ORE_SLOW = { diagram: 3000 }` (repeat used 2500).
3. Change a label; in the first attempt, keep drawing while the earlier autosave is pending.
4. Press Done and watch the header.

**Expected:** immediate visible acknowledgement such as Saving while Done waits. **Actual:** unchanged Done/Esc and canvas, no saving indicator. Closure took **6,070 ms** with queued edits and **3,043 ms** on the repeat. The scripts captured the still-unchanged header 1.1 seconds after the press. Both later edits were saved; this is not lost input. These are deliberate delay tests, not claims that normal storage takes seconds.

**Evidence:** [first pending close](d3-close-waiting.png), [repeat](d3-close-waiting-repeat.png); [first script](day3-save.cjs), [repeat](day3-repeat.cjs).

**Suspected location:** `apps/desktop/src/Diagram.tsx:165–177` keeps the closing promise only in a ref; `:240` renders Done without a pending state. Only failure gets visible state.

## Known rows seen again

- **F990: stranded renamed drawing**, with a different trigger and the inverse old/new filename mismatch. Treat finding 3 as a related recurrence for triage, not a claim that the original name-before-first-save reproduction returned.
- F1013’s text-note draft fix was not retested; finding 1 concerns drawing scenes.
- F991’s whole-block cross-note copy was not repeated. Finding 2 copies boxes inside an open drawing and corrupts its underlying skill note.
- F992’s large-paste performance claim was not repeated. Small box pastes measured 14 and 57 ms.
- No other known fixed row was confirmed to return. Specified known-open rows were excluded.

## What passed

- Ten-box map: mouse-created boxes, keyboard-linked nodes, eight labelled arrows; correct labels in saved JSON.
- Source and skill diagrams were created/edited across all four Mac dates.
- Moving and resizing a connected box, relabelling, deletion/Undo, grouping/ungrouping and alignment/Undo preserved a readable scene.
- Twenty label edits could be undone and redone while the drawing stayed open.
- Copying boxes within a drawing worked; cross-note drawing contents copied, subject to the underlying skill-note corruption above.
- Plain text and a screenshot pasted into the drawing; the final scene retains its image element and embedded image data.
- Multiple drawings, prose above/between/below, a toggle and a callout survived subsequent reloads and valid Markdown serialization.
- A library-back reread while the drawing stayed open retained the newer drawing edit; this was an unchanged-file reread, not an external file-edit conflict test.
- Retry saved a failed drawing without leaving it; delayed writes retained later edits in order.
- Collected remained usable and showed its key points/questions/highlights; diagrams remain in Source note, not Collected. That absence alone is not filed as a defect.
- Four explicit Good ratings persisted on the correct days. A real Explain grade marked 2/2, suggested Easy, and the saved rating remained the learner’s chosen Good.
- Drawing time did not inflate daily review minutes; the four final day counters match the saved review records.

## Saved-file and day reconciliation

[Audit](audit.json) contains every snapshot’s diagram inventory, links, labels, image checks, note checks and review/session records. Snapshots were taken at day boundaries and named checkpoints, not after every autosave. Final state: **10 valid drawing JSON files, 160 elements, unique IDs within each file, no missing embedded image data**. The note references include **three broken links** from finding 3; two skill drawing links were replaced by clipboard text in finding 2. All four day snapshots were inspected. The early Day 1 skill snapshot was taken before its final note callback settled; later state corrects that temporary mismatch.

| Day | Our recorded rating | Review time on disk and in Today | Saved next due | Ending |
| --- | --- | ---: | --- | --- |
| Nov 30 | Testing-effect Fact: Good | 34,257 ms | Dec 15 | 1 kept, +18 days |
| Dec 1 | Hypercorrection Fact: Good | 13,711 ms | Dec 7 | 1 kept, +5 days |
| Dec 2 | Illusion-of-competence Explain: Good | 38,196 ms | Dec 20 | 1 kept, +22 days, Learning cut |
| Dec 3 | Five workflow patterns Fact: Good | 6,769 ms | Dec 13 | 1 kept, +12 days |

Each date used forward-only `setSystemTime` before reload. Final Today reports all four dates short, zero goals met and 10 minutes per day. Its due count after the rating was **4, 5, 8, 11**; the corresponding pre-rating fetched queues held **5, 6, 9, 12**. No just-rated future-due exercise was seen returning early. This is a consistency check, not an independent FSRS recomputation. Day 1’s `new_today:1` belongs to a **pre-existing seed finishing review** with no elapsed time, not our rating; later days report zero new reviewed. Exercise files rose from 8 to 19 as background work ran; no new-exercise limit was approached. Review measures each exercise’s active time and caps at three minutes (`review-session.ts:422–450,557`); none of our attempts reached that cap.

The phone’s filesystem seed has **zero `.excalidraw` files** and its opened note has **zero diagram blocks**. [Phone note](d4-phone-note-no-diagrams.png). The two copies do not sync in this setup, and direct seed mutation was forbidden, so same-note diagram rendering, pan and clipping remain **unverified**, not passed or failed.

## Where the minutes went

Reading, drawing and recovery were not continuously timed. Tool-call gaps include inspection and scripting, so they are not presented as human learning minutes. Waiting overlaps other activities.

| Day | Review | Reading / drawing | Adding | Measured waiting | Lost / recovery |
| --- | ---: | --- | --- | --- | --- |
| 1 | 0:34.257 | Read retrieval article; ten-box source map and skill practice map; unmetered | 2 diagrams, no sources | Diagram opening 0.814 s | Source rename later found stranded; recovery unmetered |
| 2 | 0:13.711 | Rearranging, twenty edits/Undo/Redo, copying, text/image paste; unmetered | Copied boxes, 1 embedded screenshot | Reopen 0.332 s; small pastes 0.014/0.057 s | Lost drawing history twice; skill note polluted; source link manually recovered through UI |
| 3 | 0:38.196 | Nested diagrams, surrounding prose, save/reload/reread; unmetered | 6 drawing files | Delayed Done 6.070 + 3.043 s; final 2.812 s of AI wait measured | Two unsaved boxes lost; second skill-note paste corrupts note; recovery unmetered |
| 4 | 0:06.769 | Return, source/skill edits, search, Collected, phone note; unmetered | 2 diagram files | Phone launch to row about 1.376 s | Two additional stranded links; diagram words not found; phone fixture lacks drawing |

## Felt slow

Slowest measured waits first:

| Operation | Measured time | Interpretation |
| --- | ---: | --- |
| Day 3 Done with queued drawing edits | 6,070 ms | Injected 3 s replies; no saving feedback |
| Day 3 Done repeat | 3,043 ms | Injected 2.5 s reply; no saving feedback |
| Day 3 final portion of Explain grading | 2,812 ms | Checking shown; **partial wait**, not total AI time |
| Day 4 phone launch to visible source row | ~1,376 ms | Navigation crosses a performance-clock origin; approximate launch measure |
| Day 4 search observation windows | 1,021 / 1,012 / 1,012 / 997 ms | Each includes an intentional 900 ms settling interval and screenshot; **not search latency** |
| Day 1 insert/open diagram | 814 ms | Includes typing `/diagram` and opening it; not a first-feedback measurement |
| Day 2 reopen map | 332 ms | Until drawing canvas exists |
| Day 2 twenty label edits | 255 ms total | Scripted sequence, not one slow press |
| Day 1 navigation | 158 ms | Navigation only, not fully usable Home |
| Day 2 cross-note box paste | 57 ms | Drawing response; later underlying-note corruption still occurred |
| Day 2 twenty redos | 54 ms total | Passed while drawing open |
| Day 3 show answer/rating controls | 51 ms | Raw timing named “real Explain grade” prematurely ended here; grading was still running |
| Day 2 twenty undos | 50 ms total | Passed while drawing open |
| Day 1 Start review click | 45 ms | Opened skill picker |
| Day 1 Enter from picker | 18 ms | Review shell only; raw “review usable” label is too broad |
| Day 2 within-drawing paste | 14 ms | Passed |
| Day 2 Undo after reopening | 2 ms key dispatch | No resulting undo; latency is not the issue |

The complete raw measurements are retained in `timings.jsonl`, including mislabeled/incomplete measures above. No claim of comprehensive first-painted feedback within 100 ms. No naturally occurring multi-second canvas stall was established. The repeatable silent wait is the injected slow-save case.
